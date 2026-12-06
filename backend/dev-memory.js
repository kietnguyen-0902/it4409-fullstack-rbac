// Khởi chạy Backend cục bộ với MongoDB trong bộ nhớ (không cần cài MongoDB hay tạo Atlas trước)
process.env.JWT_SECRET = process.env.JWT_SECRET || "local-dev-secret-key-at-least-32-chars";
process.env.ACCESS_TOKEN_TTL = process.env.ACCESS_TOKEN_TTL || "3600";
process.env.CORS_ORIGINS =
  process.env.CORS_ORIGINS ||
  "http://127.0.0.1:5500,http://localhost:5500,https://kietnguyen0902.gamer.free,http://kietnguyen0902.gamer.free";

const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const app = require("./server");
const { seedDatabase } = require("./seed");

async function main() {
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri("it4409_rbac");
  await mongoose.connect(uri);
  console.log("Connected to In-Memory MongoDB:", uri);
  await seedDatabase();

  const PORT = Number(process.env.PORT || 3001);
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}/api/v1`);
  });

  process.on("SIGINT", async () => {
    await mongoose.disconnect();
    await mongod.stop();
    process.exit(0);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
