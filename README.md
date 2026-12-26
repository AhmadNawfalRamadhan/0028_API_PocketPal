# PocketPal Backend

REST API backend untuk aplikasi PocketPal, sebuah aplikasi virtual pet. Project ini menggunakan Node.js, Express, dan MySQL.

## Fitur

- Registrasi dan login pengguna
- Access token dan refresh token JWT
- CRUD profil pengguna
- Peran `USER` dan `ADMIN`
- Pengelolaan password dan logout
- Database MySQL dengan skema dan data awal
- Validasi input, bcrypt, Helmet, dan logging request
- Data awal untuk spesies, item, reward, dan akun Admin

## Teknologi

- Node.js
- Express.js
- MySQL / MariaDB
- `mysql2`
- JSON Web Token
- `bcryptjs`
- Helmet
- Morgan
- dotenv

## Persyaratan

- Node.js 18 atau lebih baru
- MySQL atau MariaDB
- npm

## Instalasi

```bash
git clone <URL_REPOSITORY_GITHUB>
cd <NAMA_FOLDER_REPOSITORY>
npm install
```

## Konfigurasi Environment

Buat file `.env` di root project:

```env
PORT=3000
NODE_ENV=development

JWT_SECRET=ganti_dengan_secret_minimal_32_karakter
ACCESS_TTL=15m
REFRESH_TTL_DAYS=7
BCRYPT_COST=10

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=pocketpal

ADMIN_USERNAME=admin
ADMIN_EMAIL=admin@pocketpal.local
ADMIN_PASSWORD=Admin12345
```

> Jangan commit file `.env`. File ini sudah masuk `.gitignore`.

`JWT_SECRET` wajib diisi dan sebaiknya minimal 32 karakter. `DB_NAME` juga wajib diisi.

## Setup Database

Pastikan MySQL/MariaDB sudah aktif, lalu jalankan:

```bash
npm run db:setup
```

Perintah tersebut akan:

- Membuat database jika belum ada
- Membuat tabel dari `database/schema.sql`
- Menambahkan data awal spesies, item, dan reward
- Membuat akun Admin jika belum ada

## Menjalankan Server

Development dengan restart otomatis:

```bash
npm run dev
```

Production:

```bash
npm start
```

Server berjalan pada:

```text
http://localhost:3000/api
```

Jika port diubah melalui `.env`, sesuaikan URL tersebut.

## Health Check

```bash
curl http://localhost:3000/api/health
```

Response:

```json
{
  "success": true,
  "data": {
    "status": "ok"
  },
  "message": null
}
```

## Endpoint API

Semua endpoint berada di bawah prefix `/api`.

### Auth

| Method | Endpoint | Auth | Deskripsi |
|---|---|---|---|
| `POST` | `/api/auth/register` | Tidak | Registrasi pengguna |
| `POST` | `/api/auth/login` | Tidak | Login dan mendapatkan token |
| `POST` | `/api/auth/refresh` | Tidak | Memperbarui access/refresh token |
| `POST` | `/api/auth/logout` | Bearer token | Logout |

### Profil Pengguna

| Method | Endpoint | Auth | Deskripsi |
|---|---|---|---|
| `GET` | `/api/users/me` | Bearer token | Membaca profil sendiri |
| `PUT` | `/api/users/me` | Bearer token | Mengubah username/email |
| `PUT` | `/api/users/me/password` | Bearer token | Mengubah password |
| `DELETE` | `/api/users/me` | Bearer token | Menghapus akun sendiri |

### Admin

| Method | Endpoint | Auth | Deskripsi |
|---|---|---|---|
| `GET` | `/api/users?q=&page=&limit=` | Admin | Menampilkan daftar pengguna |
| `PUT` | `/api/users/:id/role` | Admin | Mengubah role pengguna |
| `DELETE` | `/api/users/:id` | Admin | Menghapus pengguna |

## Contoh Request

### Register

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "test_user",
    "email": "test@example.com",
    "password": "Test1234",
    "confirm_password": "Test1234"
  }'
```

Username terdiri dari 3–20 karakter berupa huruf, angka, atau underscore. Password minimal 8 karakter dan wajib mengandung huruf serta angka.

### Login

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "test@example.com",
    "password": "Test1234"
  }'
```

Response login berisi `access_token` dan `refresh_token`.

### Membaca Profil

```bash
curl http://localhost:3000/api/users/me \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

### Mengubah Profil

```bash
curl -X PUT http://localhost:3000/api/users/me \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"username": "user_baru"}'
```

### Menghapus Akun

```bash
curl -X DELETE http://localhost:3000/api/users/me \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

## Format Response

Response berhasil:

```json
{
  "success": true,
  "data": {},
  "message": null
}
```

Response gagal:

```json
{
  "success": false,
  "message": "Pesan error"
}
```

## Struktur Project

```text
.
├── database/
│   ├── schema.sql
│   ├── setup.js
│   └── seed-data.js
├── src/
│   ├── config/
│   │   ├── db.js
│   │   └── env.js
│   ├── controllers/
│   ├── middleware/
│   ├── routes/
│   ├── services/
│   ├── utils/
│   └── app.js
├── server.js
├── package.json
└── .env
```

## Catatan

- Route `/api` sendiri tidak tersedia. Gunakan `/api/health` untuk cek server.
- Browser dapat otomatis meminta `/favicon.ico`; endpoint tersebut tidak disediakan oleh backend.
- Gunakan akun test yang berbeda untuk menghindari konflik username/email.
- Jangan gunakan password Admin default pada production.
