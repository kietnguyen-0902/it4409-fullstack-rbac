# IT4409 - Fullstack User Management & RBAC

Ứng dụng Fullstack quản lý người dùng và phân quyền theo vai trò (Role-Based Access Control - RBAC) cho học phần **Công nghệ Web và Dịch vụ trực tuyến (IT4409)**.

## Cấu trúc thư mục

```text
rbac-app/
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── server.js
│   ├── seed.js
│   ├── dev-memory.js
│   ├── test-t01-t24.js
│   ├── models/
│   │   ├── Permission.js
│   │   ├── Role.js
│   │   └── User.js
│   ├── middleware/
│   │   └── auth.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── users.js
│   │   ├── roles.js
│   │   └── permissions.js
│   └── utils/
│       ├── http.js
│       └── rbac.js
├── frontend/
│   └── index.html
├── postman/
│   └── RBAC-T01-T24.postman_collection.json
└── render.yaml
```

## Chạy cục bộ (không cần cài MongoDB)

```bash
cd backend
npm install
npm run dev:memory
```

Hoặc chạy toàn bộ bộ kiểm thử tự động `T01–T24`:

```bash
cd backend
npm test
```

## Chạy với MongoDB Atlas

1. Sao chép `backend/.env.example` thành `backend/.env` và điền `MONGODB_URI`, `JWT_SECRET`.
2. Cập nhật thông tin sinh viên thật trong `backend/seed.js`.
3. Chạy seed dữ liệu:
   ```bash
   cd backend
   npm run seed
   npm start
   ```
4. Mở `frontend/index.html` bằng VS Code Live Server (`http://127.0.0.1:5500/frontend/index.html`).

## Triển khai Online

1. **Database (MongoDB Atlas)**: Tạo cluster M0 Free, bật Network Access `0.0.0.0/0`, lấy `MONGODB_URI` với database `it4409_rbac`.
2. **Backend (Render.com)**: Tạo Web Service từ repo GitHub này (Root Directory: `backend`, Build: `npm install`, Start: `npm start`), khai báo các biến môi trường `MONGODB_URI`, `JWT_SECRET`, `ACCESS_TOKEN_TTL=3600`, `CORS_ORIGINS=https://kietnguyen0902.gamer.free,http://kietnguyen0902.gamer.free`.
3. **Frontend (InfinityFree)**: Đổi `API_BASE` trong `frontend/index.html` sang `https://<your-render-app>.onrender.com/api/v1`, sau đó tải `index.html` lên thư mục `htdocs/` của domain `kietnguyen0902.gamer.free`.
