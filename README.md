# Dare Beauty Training Institute

**ደሬ የሴቶች እና የወንዶች የውበት ሙያ ማሰልጠኛ ተቋም**

Premium vocational beauty academy management platform for Dare Women's & Men's Beauty Training Institute — Burayu, Sheger City, Oromia, Ethiopia.

---

## Tech Stack

| Component | Technology |
|---|---|
| Frontend | React 19 |
| Frontend language | TypeScript |
| Backend language | PHP 8.4 |
| Backend framework | Laravel 13.42+ |
| Database | MySQL 8.4 |
| ORM | Laravel Eloquent |
| Application type | Progressive Web App (PWA) |
| Build tool | Vite |

### Frontend

| Technology | Purpose |
|---|---|
| React 19 + TypeScript | UI |
| Vite 8 | Dev server, bundling, `/api` proxy |
| React Router 8 | Client-side routing |
| vite-plugin-pwa (Workbox) | Web app manifest, service worker, offline app shell |
| Tailwind CSS v4 | Styling |
| Motion | Animations & transitions |
| Lucide React | Icons |
| Recharts | Charts |
| React Hook Form + Zod | Forms & validation |

### Backend

| Technology | Version | Purpose |
|---|---|---|
| PHP | 8.4+ | Runtime |
| Laravel | 13.42+ | HTTP API, routing, validation |
| MySQL | 8.4 | Primary relational database |
| Eloquent ORM | — | Database access layer |
| firebase/php-jwt | 7 | JWT signing & verification (HS256, Bearer tokens) |
| Groq API | — | AI chat assistant (`llama-3.1-8b-instant`) |

---

## Project Structure

```
Dare-Beauty-Training/
├── frontend/                   # React + Vite PWA
│   ├── index.html              # HTML shell (fonts, theme script)
│   ├── public/                 # Images, video, PWA icons
│   ├── src/
│   │   ├── main.tsx            # Entry: router, theme, service worker
│   │   ├── App.tsx             # Routes
│   │   ├── pages/              # Route pages (home, auth, dashboards)
│   │   ├── components/         # Reusable UI components
│   │   ├── data/               # Static institute data
│   │   ├── types/              # TypeScript type definitions
│   │   └── utils/              # Utility functions
│   └── vite.config.ts          # PWA manifest, /api/* → http://localhost:4000 proxy
│
└── backend/                    # Laravel 13 API
    ├── app/
    │   ├── Http/Controllers/Api/   # Auth, students, attendance, applications, instructors, chat
    │   ├── Http/Middleware/        # JWT auth + role checks
    │   ├── Models/                 # Eloquent models
    │   └── Services/               # JWT, Groq chat
    ├── database/               # Migrations, seeders, factories
    ├── routes/api.php          # API routes
    └── tests/Feature/          # API tests
```

---

## Getting Started

### Prerequisites

- PHP 8.4+ and Composer 2
- MySQL 8.4
- Node.js 20+ and npm 10+ (frontend)

### 1. Create the database

```bash
sudo mysql -e "CREATE DATABASE dare_beauty CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  CREATE USER 'dare_beauty'@'localhost' IDENTIFIED BY '<password>';
  GRANT ALL PRIVILEGES ON dare_beauty.* TO 'dare_beauty'@'localhost';"
```

### 2. Set up the backend

```bash
cd backend
cp .env.example .env    # fill in DB_PASSWORD, JWT_SECRET (≥ 32 chars), GROQ_API_KEY
composer setup          # install, app key, migrate + seed demo data
```

### 3. Install the frontend

```bash
cd frontend && npm install
```

### 4. Run development servers

```bash
# Backend (Laravel) — http://localhost:4000
cd backend && composer dev

# Frontend (Vite) — http://localhost:3100
cd frontend && npm run dev
```

### Production build (PWA)

```bash
cd frontend
npm run build     # type-check + build to dist/, with manifest and service worker
npm run preview   # serve dist/ locally (also proxies /api)
```

Deploy `frontend/dist/` as static files with every unknown path falling back to `index.html`,
and route `/api/*` on the same domain to the Laravel backend. The PWA needs HTTPS (or `localhost`)
to install and use its service worker; API requests are never served from the cache.

### PWA behaviour

- **Install:** an "Install App" button in the top navbar appears when the browser can install the app (Chrome/Edge/Android; icon-only on narrow phones);
  on iPhone/iPad Safari it shows "Share → Add to Home Screen" instructions. iOS gets launch screens for current devices.
- **Updates:** a new release is downloaded in the background, then the user is asked "Refresh now / Later",
  so an update never reloads a page with unsaved input.
- **Offline:** the app opens offline and shows an offline banner. Signing in and sending forms need the
  server; when it can't be reached the user sees an error and is never signed in.
- PWA code: `frontend/vite.config.ts` (manifest, caching) and `frontend/src/components/pwa/`.

Starting accounts (seeded): an admin, an instructor and a student. Their passwords are not in the
code: set `SEED_ADMIN_PASSWORD`, `SEED_INSTRUCTOR_PASSWORD` and `SEED_STUDENT_PASSWORD` in `backend/.env`,
or leave them empty and `db:seed` prints random ones once. Change a password any time with
`php artisan user:password <email or phone>`.

### Tests

```bash
cd backend && php artisan test
```

---

## Environment Variables (`backend/.env`)

| Variable | Description |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` | MySQL connection |
| `JWT_SECRET` | HS256 signing secret, at least 32 characters |
| `GROQ_API_KEY` | Groq API key for the AI chat assistant |
| `FRONTEND_URL` | Frontend origin allowed by CORS (default `http://localhost:3100`) |
| `APP_URL` | Public URL of the API (default `http://localhost:4000`) |

The full API reference is in [backend/README.md](backend/README.md).
