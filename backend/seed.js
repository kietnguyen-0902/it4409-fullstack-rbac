require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const Permission = require("./models/Permission");
const Role = require("./models/Role");
const User = require("./models/User");

const PERMISSIONS = [
  ["users:read", "Xem danh sách và chi tiết người dùng"],
  ["users:create", "Tạo người dùng"],
  ["users:update", "Sửa thông tin, khóa/mở khóa người dùng"],
  ["users:delete", "Xóa người dùng"],
  ["roles:read", "Xem role và quyền của role"],
  ["roles:create", "Tạo role"],
  ["roles:update", "Sửa role, thay bộ quyền của role"],
  ["roles:delete", "Xóa role"],
  ["roles:assign", "Gán / gỡ role cho người dùng"],
  ["permissions:read", "Xem danh mục quyền"],
].map(([code, description]) => ({
  code,
  resource: code.split(":")[0],
  action: code.split(":")[1],
  description,
}));

// Ma trận quyền theo mục II.1.5 + 1 vai trò tùy chỉnh (isSystem: false) theo mục III.1.11
const ROLES = [
  {
    code: "super-admin",
    name: "Quản trị viên tối cao",
    description: "Toàn quyền quản trị hệ thống",
    isSystem: true,
    permissions: PERMISSIONS.map((p) => p.code),
  },
  {
    code: "user-manager",
    name: "Quản lý người dùng",
    description: "Xem, tạo, sửa, khóa/mở khóa người dùng và gán vai trò",
    isSystem: true,
    permissions: [
      "users:read",
      "users:create",
      "users:update",
      "roles:read",
      "roles:assign",
      "permissions:read",
    ],
  },
  {
    code: "auditor",
    name: "Kiểm toán viên",
    description: "Chỉ xem danh sách người dùng, vai trò và danh mục quyền",
    isSystem: true,
    permissions: ["users:read", "roles:read", "permissions:read"],
  },
  {
    code: "member",
    name: "Thành viên",
    description: "Người dùng cơ bản, chỉ xem hồ sơ cá nhân",
    isSystem: true,
    permissions: [],
  },
  {
    code: "tro-giang",
    name: "Trợ giảng",
    description: "Vai trò tùy chỉnh: hỗ trợ xem danh sách người dùng và vai trò",
    isSystem: false,
    permissions: ["users:read", "roles:read"],
  },
];

// TODO: Thay bằng thông tin thật (MSSV, Họ tên, nhóm BTL, các bạn xung quanh) trước khi nộp
const USERS = [
  // 1. Bản thân ở vị trí đầu tiên (super-admin)
  {
    email: "20220000@sis.hust.edu.vn",
    fullName: "Nguyễn Anh Kiệt",
    phone: "+84912345678",
    password: "Admin@2026",
    roles: ["super-admin"],
  },
  // 2. Thành viên nhóm BTL (user-manager, auditor)
  {
    email: "thanhvien1@sis.hust.edu.vn",
    fullName: "Trần Thị Thành Viên",
    phone: "+84912345671",
    password: "Manager@2026",
    roles: ["user-manager"],
  },
  {
    email: "thanhvien2@sis.hust.edu.vn",
    fullName: "Lê Văn Kiểm Toán",
    phone: "+84912345672",
    password: "Auditor@2026",
    roles: ["auditor"],
  },
  // 3. Các bạn ngồi xung quanh (member + 1 người được gán vai trò tự tạo tro-giang)
  {
    email: "banhoc1@sis.hust.edu.vn",
    fullName: "Phạm Minh Quân",
    phone: "+84912345673",
    password: "Member@2026",
    roles: ["member", "tro-giang"],
  },
  {
    email: "banhoc2@sis.hust.edu.vn",
    fullName: "Hoàng Thị Lan",
    phone: "+84912345674",
    password: "Member@2026",
    roles: ["member"],
  },
  {
    email: "an.nguyen@sis.hust.edu.vn",
    fullName: "Nguyễn Văn An",
    phone: "+84912345675",
    password: "Member@2026",
    roles: ["member"],
  },
  // 4. Tài khoản riêng cho giảng viên kiểm tra (mục 1.2 báo cáo)
  {
    email: "gv.admin@sis.hust.edu.vn",
    fullName: "Giảng viên (Super Admin)",
    phone: null,
    password: "GvAdmin@2026",
    roles: ["super-admin"],
  },
  {
    email: "gv.manager@sis.hust.edu.vn",
    fullName: "Giảng viên (User Manager)",
    phone: null,
    password: "GvManager@2026",
    roles: ["user-manager"],
  },
  {
    email: "gv.auditor@sis.hust.edu.vn",
    fullName: "Giảng viên (Auditor)",
    phone: null,
    password: "GvAuditor@2026",
    roles: ["auditor"],
  },
  {
    email: "gv.member@sis.hust.edu.vn",
    fullName: "Giảng viên (Member)",
    phone: null,
    password: "GvMember@2026",
    roles: ["member"],
  },
];

async function seedDatabase() {
  await Promise.all([
    Permission.deleteMany({}),
    Role.deleteMany({}),
    User.deleteMany({}),
  ]);
  await Promise.all([Permission.init(), Role.init(), User.init()]); // tạo unique index

  await Permission.insertMany(PERMISSIONS);
  const roles = await Role.insertMany(ROLES);
  const roleId = Object.fromEntries(roles.map((r) => [r.code, r._id]));

  for (const u of USERS) {
    await User.create({
      email: u.email,
      fullName: u.fullName,
      phone: u.phone ?? null,
      passwordHash: await bcrypt.hash(u.password, 10),
      roles: u.roles.map((code) => roleId[code]),
    });
  }
  console.log(`Đã tạo ${PERMISSIONS.length} quyền, ${roles.length} role, ${USERS.length} người dùng.`);
}

if (require.main === module) {
  (async () => {
    try {
      await mongoose.connect(process.env.MONGODB_URI);
      await seedDatabase();
      await mongoose.disconnect();
    } catch (err) {
      console.error("Seed error:", err.message);
      process.exit(1);
    }
  })();
}

module.exports = { PERMISSIONS, ROLES, USERS, seedDatabase };
