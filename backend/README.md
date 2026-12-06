# Dare Beauty Training Institute — API

Laravel 13.42+ / PHP 8.4+ / MySQL 8.4 API for the React + Vite PWA in `../frontend`.
The frontend (Vite) proxies `/api/*` to `http://localhost:4000` (see `frontend/vite.config.ts`).

## Setup

```bash
# 1. MySQL: create the database and a user (once)
sudo mysql -e "CREATE DATABASE dare_beauty CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  CREATE USER 'dare_beauty'@'localhost' IDENTIFIED BY '<password>';
  GRANT ALL PRIVILEGES ON dare_beauty.* TO 'dare_beauty'@'localhost';"

# 2. Install, configure (.env: DB_*, JWT_SECRET ≥ 32 chars, GROQ_API_KEY), migrate + seed
composer setup

# 3. Run on :4000
composer dev
```

Starting accounts (seeded): an admin, an instructor and a student. Their passwords are not in the
code: set `SEED_ADMIN_PASSWORD`, `SEED_INSTRUCTOR_PASSWORD` and `SEED_STUDENT_PASSWORD` in `backend/.env`,
or leave them empty and `db:seed` prints random ones once. Change a password any time with
`php artisan user:password <email or phone>`.

## Tests

```bash
php artisan test                                   # in-memory SQLite
DB_CONNECTION=mysql DB_DATABASE=dare_beauty_test php artisan test   # against MySQL
```

## API

| Method | Path | Access |
|---|---|---|
| POST | `/api/auth/signin` | public (10/min per IP) |
| POST | `/api/auth/signup` | public, roles Applicant/Student/Instructor only |
| GET | `/api/auth/me` | token |
| GET | `/api/dashboard/students`, `/students/{id}` | Admin, Instructor |
| POST, PATCH, DELETE | `/api/dashboard/students[/{id}]` | Admin |
| GET | `/api/dashboard/attendance?studentId=&date=` | Admin, Instructor; Students see only their own |
| POST | `/api/dashboard/attendance` | Admin, Instructor (re-marking updates) |
| GET | `/api/dashboard/instructors`, `/instructors/{id}` | Admin, Instructor |
| GET | `/api/applications` | Admin |
| POST | `/api/applications` | public, multipart, `paymentReceipt` image/PDF ≤ 5 MB |
| PATCH | `/api/applications/{id}/approve`, `/reject` | Admin |
| POST | `/api/chat`, `/api/chat/stream` (SSE) | public (20/min per IP) |
| GET | `/api/health` | public |

Auth is a Bearer JWT (HS256, 7 days) returned by sign-in/sign-up. Errors are `{ "error": "..." }`;
validation errors are `400` and also carry `errors` per field.
