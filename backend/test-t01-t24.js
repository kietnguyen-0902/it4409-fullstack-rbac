// Automated verification script for T01-T24 against a real in-memory MongoDB instance
process.env.JWT_SECRET = "test-secret-key-for-t01-t24-verification-2026";
process.env.ACCESS_TOKEN_TTL = "3600";
process.env.CORS_ORIGINS = "http://127.0.0.1:5500,https://kietnguyen0902.gamer.free";

const assert = require("assert");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const app = require("./server");
const { seedDatabase } = require("./seed");

async function req(baseUrl, method, path, { token, body, rawBody, headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  let payload;
  if (rawBody !== undefined) {
    h["Content-Type"] = "application/json";
    payload = rawBody;
  } else if (body !== undefined) {
    h["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${path}`, { method, headers: h, body: payload });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch (_) {}
  return { status: res.status, headers: res.headers, json, text };
}

async function login(baseUrl, email, password) {
  const r = await req(baseUrl, "POST", "/auth/tokens", {
    body: { grantType: "password", email, password },
  });
  assert.strictEqual(r.status, 200, `Login failed for ${email}: ${r.text}`);
  return r.json.accessToken;
}

async function runTests() {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri("it4409_rbac"));
  await seedDatabase();

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  const results = [];
  async function test(id, desc, fn) {
    try {
      const actual = await fn();
      results.push({ id, desc, status: "PASS", actual });
      console.log(`[PASS] ${id}: ${desc} -> ${actual}`);
    } catch (err) {
      results.push({ id, desc, status: "FAIL", actual: err.message });
      console.error(`[FAIL] ${id}: ${desc} -> ${err.message}`);
    }
  }

  try {
    const adminToken = await login(baseUrl, "20220000@sis.hust.edu.vn", "Admin@2026");
    const managerToken = await login(baseUrl, "thanhvien1@sis.hust.edu.vn", "Manager@2026");
    const auditorToken = await login(baseUrl, "thanhvien2@sis.hust.edu.vn", "Auditor@2026");
    const memberToken = await login(baseUrl, "banhoc2@sis.hust.edu.vn", "Member@2026");

    const meManager = (await req(baseUrl, "GET", "/me", { token: managerToken })).json;
    const rolesRes = (await req(baseUrl, "GET", "/roles?limit=100", { token: adminToken })).json;
    const roleByCode = Object.fromEntries(rolesRes.data.map((r) => [r.code, r]));

    let createdUserId = null;

    await test("T01", "GET /users không có token -> 401 UNAUTHENTICATED", async () => {
      const r = await req(baseUrl, "GET", "/users");
      assert.strictEqual(r.status, 401);
      assert.strictEqual(r.json.error.code, "UNAUTHENTICATED");
      return `${r.status} ${r.json.error.code}`;
    });

    await test("T02", "GET /users bằng member -> 403 FORBIDDEN", async () => {
      const r = await req(baseUrl, "GET", "/users", { token: memberToken });
      assert.strictEqual(r.status, 403);
      assert.strictEqual(r.json.error.code, "FORBIDDEN");
      return `${r.status} ${r.json.error.code}`;
    });

    await test("T03", "GET /users?page=2&limit=3&sort=fullName bằng auditor -> 200, meta đúng", async () => {
      const r = await req(baseUrl, "GET", "/users?page=2&limit=3&sort=fullName", {
        token: auditorToken,
      });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.meta.page, 2);
      assert.strictEqual(r.json.meta.limit, 3);
      assert.strictEqual(r.json.data.length, 3);
      return `${r.status}, page=${r.json.meta.page}, totalItems=${r.json.meta.totalItems}`;
    });

    await test("T04", "GET /users?q=nguyen&status=active bằng auditor -> 200, chỉ bản ghi khớp", async () => {
      const r = await req(baseUrl, "GET", "/users?q=nguyen&status=active", {
        token: auditorToken,
      });
      assert.strictEqual(r.status, 200);
      assert.ok(r.json.data.length >= 1);
      assert.ok(r.json.data.every((u) => u.status === "active"));
      return `${r.status}, matched=${r.json.data.length}`;
    });

    await test("T05", "GET /users?limit=500 bằng auditor -> 400 INVALID_QUERY_PARAMETER", async () => {
      const r = await req(baseUrl, "GET", "/users?limit=500", { token: auditorToken });
      assert.strictEqual(r.status, 400);
      assert.strictEqual(r.json.error.code, "INVALID_QUERY_PARAMETER");
      return `${r.status} ${r.json.error.code}`;
    });

    await test("T06", "POST /users hợp lệ bằng user-manager -> 201 + Location + không có passwordHash", async () => {
      const r = await req(baseUrl, "POST", "/users", {
        token: managerToken,
        body: {
          email: "le.cuong@sis.hust.edu.vn",
          fullName: "Lê Văn Cường",
          phone: "+84901112233",
          password: "Init@2026",
        },
      });
      assert.strictEqual(r.status, 201);
      assert.ok(r.headers.get("location").includes(r.json.id));
      assert.strictEqual(r.json.passwordHash, undefined);
      createdUserId = r.json.id;
      return `${r.status}, Location=${r.headers.get("location")}`;
    });

    await test("T07", "POST /users trùng email -> 409 EMAIL_ALREADY_EXISTS", async () => {
      const r = await req(baseUrl, "POST", "/users", {
        token: managerToken,
        body: {
          email: "le.cuong@sis.hust.edu.vn",
          fullName: "Lê Văn Cường 2",
          password: "Init@2026",
        },
      });
      assert.strictEqual(r.status, 409);
      assert.strictEqual(r.json.error.code, "EMAIL_ALREADY_EXISTS");
      return `${r.status} ${r.json.error.code}`;
    });

    await test("T08", "POST /users mật khẩu 123 -> 400 WEAK_PASSWORD", async () => {
      const r = await req(baseUrl, "POST", "/users", {
        token: managerToken,
        body: {
          email: "weak@sis.hust.edu.vn",
          fullName: "Test Weak",
          password: "123",
        },
      });
      assert.strictEqual(r.status, 400);
      assert.strictEqual(r.json.error.code, "VALIDATION_ERROR");
      assert.ok(r.json.error.details.some((d) => d.issue === "WEAK_PASSWORD"));
      return `${r.status} ${r.json.error.code} (WEAK_PASSWORD)`;
    });

    await test("T09", "POST /users kèm roleIds: [super-admin] bằng user-manager -> 403 PRIVILEGE_ESCALATION", async () => {
      const r = await req(baseUrl, "POST", "/users", {
        token: managerToken,
        body: {
          email: "escalate@sis.hust.edu.vn",
          fullName: "Escalate User",
          password: "Init@2026",
          roleIds: [roleByCode["super-admin"].id],
        },
      });
      assert.strictEqual(r.status, 403);
      assert.strictEqual(r.json.error.code, "PRIVILEGE_ESCALATION");
      return `${r.status} ${r.json.error.code}`;
    });

    await test("T10", "PATCH /users/:id { phone } -> 200, các trường khác giữ nguyên", async () => {
      const r = await req(baseUrl, "PATCH", `/users/${createdUserId}`, {
        token: managerToken,
        body: { phone: "+84911222333" },
      });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.phone, "+84911222333");
      assert.strictEqual(r.json.fullName, "Lê Văn Cường");
      return `${r.status}, phone=${r.json.phone}, fullName preserved`;
    });

    await test("T11", "PATCH /users/:id { roles: [...] } -> 400 FIELD_NOT_ALLOWED", async () => {
      const r = await req(baseUrl, "PATCH", `/users/${createdUserId}`, {
        token: managerToken,
        body: { roles: [roleByCode["super-admin"].id] },
      });
      assert.strictEqual(r.status, 400);
      assert.ok(r.json.error.details.some((d) => d.issue === "FIELD_NOT_ALLOWED"));
      return `${r.status} ${r.json.error.code} (FIELD_NOT_ALLOWED)`;
    });

    await test("T12", "PATCH /users/<chính mình> { status: locked } -> 403 SELF_ACTION_FORBIDDEN", async () => {
      const r = await req(baseUrl, "PATCH", `/users/${meManager.id}`, {
        token: managerToken,
        body: { status: "locked" },
      });
      assert.strictEqual(r.status, 403);
      assert.strictEqual(r.json.error.code, "SELF_ACTION_FORBIDDEN");
      return `${r.status} ${r.json.error.code}`;
    });

    await test("T13", "PUT /users/:id/roles/<auditor> gọi 2 lần -> 204, 204; không trùng", async () => {
      const r1 = await req(baseUrl, "PUT", `/users/${createdUserId}/roles/${roleByCode["auditor"].id}`, {
        token: managerToken,
      });
      const r2 = await req(baseUrl, "PUT", `/users/${createdUserId}/roles/${roleByCode["auditor"].id}`, {
        token: managerToken,
      });
      const rolesAfter = await req(baseUrl, "GET", `/users/${createdUserId}/roles`, {
        token: managerToken,
      });
      const auditorCount = rolesAfter.json.data.filter((x) => x.code === "auditor").length;
      assert.strictEqual(r1.status, 204);
      assert.strictEqual(r2.status, 204);
      assert.strictEqual(auditorCount, 1);
      return `204, 204; auditorCount=${auditorCount}`;
    });

    await test("T14", "PUT /users/:id/roles/<super-admin> bằng user-manager -> 403 PRIVILEGE_ESCALATION", async () => {
      const r = await req(baseUrl, "PUT", `/users/${createdUserId}/roles/${roleByCode["super-admin"].id}`, {
        token: managerToken,
      });
      assert.strictEqual(r.status, 403);
      assert.strictEqual(r.json.error.code, "PRIVILEGE_ESCALATION");
      return `${r.status} ${r.json.error.code}`;
    });

    await test("T15", "Gỡ user-manager của A rồi A gọi GET /users bằng token cũ -> 403 ngay lập tức", async () => {
      const del = await req(
        baseUrl,
        "DELETE",
        `/users/${meManager.id}/roles/${roleByCode["user-manager"].id}`,
        { token: adminToken }
      );
      assert.strictEqual(del.status, 204);
      const after = await req(baseUrl, "GET", "/users", { token: managerToken });
      assert.strictEqual(after.status, 403);
      assert.strictEqual(after.json.error.code, "FORBIDDEN");
      // Khôi phục lại vai trò user-manager cho các test sau
      await req(baseUrl, "PUT", `/users/${meManager.id}/roles/${roleByCode["user-manager"].id}`, {
        token: adminToken,
      });
      return `${after.status} ${after.json.error.code}`;
    });

    await test("T16", "DELETE /users/:id bằng user-manager -> 403 FORBIDDEN", async () => {
      const r = await req(baseUrl, "DELETE", `/users/${createdUserId}`, { token: managerToken });
      assert.strictEqual(r.status, 403);
      assert.strictEqual(r.json.error.code, "FORBIDDEN");
      return `${r.status} ${r.json.error.code}`;
    });

    await test("T17", "DELETE /users/:id bằng super-admin -> 204; GET -> 404; login -> 401", async () => {
      const rDel = await req(baseUrl, "DELETE", `/users/${createdUserId}`, { token: adminToken });
      assert.strictEqual(rDel.status, 204);
      const rGet = await req(baseUrl, "GET", `/users/${createdUserId}`, { token: adminToken });
      assert.strictEqual(rGet.status, 404);
      const rLogin = await req(baseUrl, "POST", "/auth/tokens", {
        body: { grantType: "password", email: "le.cuong@sis.hust.edu.vn", password: "Init@2026" },
      });
      assert.strictEqual(rLogin.status, 401);
      return `DELETE ${rDel.status}, GET ${rGet.status}, LOGIN ${rLogin.status}`;
    });

    await test("T18", "GET /users/abc -> 404 USER_NOT_FOUND (không phải 500)", async () => {
      const r = await req(baseUrl, "GET", "/users/abc", { token: adminToken });
      assert.strictEqual(r.status, 404);
      assert.strictEqual(r.json.error.code, "USER_NOT_FOUND");
      return `${r.status} ${r.json.error.code}`;
    });

    await test("T19", "POST /roles mã trùng -> 409 ROLE_CODE_EXISTS", async () => {
      const r = await req(baseUrl, "POST", "/roles", {
        token: adminToken,
        body: { code: "tro-giang", name: "Trợ giảng trùng", permissions: ["users:read"] },
      });
      assert.strictEqual(r.status, 409);
      assert.strictEqual(r.json.error.code, "ROLE_CODE_EXISTS");
      return `${r.status} ${r.json.error.code}`;
    });

    await test("T20", "PUT /roles/<member>/permissions -> 409 SYSTEM_ROLE_PROTECTED", async () => {
      const r = await req(baseUrl, "PUT", `/roles/${roleByCode["member"].id}/permissions`, {
        token: adminToken,
        body: { permissions: ["users:read"] },
      });
      assert.strictEqual(r.status, 409);
      assert.strictEqual(r.json.error.code, "SYSTEM_ROLE_PROTECTED");
      return `${r.status} ${r.json.error.code}`;
    });

    await test("T21", "DELETE /roles/<role đang dùng> -> 409 ROLE_IN_USE", async () => {
      const r = await req(baseUrl, "DELETE", `/roles/${roleByCode["tro-giang"].id}`, {
        token: adminToken,
      });
      assert.strictEqual(r.status, 409);
      assert.strictEqual(r.json.error.code, "ROLE_IN_USE");
      return `${r.status} ${r.json.error.code}`;
    });

    await test("T22", "PUT /roles/:id/permissions có users:fly -> 400 PERMISSION_NOT_FOUND", async () => {
      const r = await req(baseUrl, "PUT", `/roles/${roleByCode["tro-giang"].id}/permissions`, {
        token: adminToken,
        body: { permissions: ["users:read", "users:fly"] },
      });
      assert.strictEqual(r.status, 400);
      assert.strictEqual(r.json.error.code, "PERMISSION_NOT_FOUND");
      return `${r.status} ${r.json.error.code}`;
    });

    await test("T23", "Header tự đặt X-User-Role: admin với token member -> vẫn 403 (BR-09)", async () => {
      const r = await req(baseUrl, "GET", "/users", {
        token: memberToken,
        headers: { "X-User-Role": "admin" },
      });
      assert.strictEqual(r.status, 403);
      assert.strictEqual(r.json.error.code, "FORBIDDEN");
      return `${r.status} ${r.json.error.code}`;
    });

    await test("T24", "POST /users body là JSON hỏng -> 400 MALFORMED_JSON", async () => {
      const r = await req(baseUrl, "POST", "/users", {
        token: managerToken,
        rawBody: "{ invalid json",
      });
      assert.strictEqual(r.status, 400);
      assert.strictEqual(r.json.error.code, "MALFORMED_JSON");
      return `${r.status} ${r.json.error.code}`;
    });

    const passed = results.filter((x) => x.status === "PASS").length;
    console.log(`\n=== SUMMARY: ${passed}/${results.length} PASSED ===`);
    if (passed !== results.length) process.exitCode = 1;
  } finally {
    server.close();
    await mongoose.disconnect();
    await mongod.stop();
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
