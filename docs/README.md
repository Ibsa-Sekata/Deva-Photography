# Photography Studio Management System — Documentation

## Project overview

PSMS is a web-based management system for Deva Photography Studio.
It supports three roles: **ADMIN**, **PHOTOGRAPHER**, and **CUSTOMER**.

## Repository structure

```
Deva-Photography/
  frontend/   – React + TypeScript + Vite (port 5173)
  backend/    – Express + TypeScript + Prisma (port 4000)
  docs/       – Project documentation
```

## Quick start

### Prerequisites

| Tool       | Version     |
|------------|-------------|
| Node.js    | ≥ 20        |
| npm        | ≥ 10        |
| PostgreSQL | 19          |

### 1. Database

Create the database in PostgreSQL:

```sql
CREATE DATABASE psms_db;
```

### 2. Backend

```bash
cd backend
cp .env.example .env        # then fill in DATABASE_URL and JWT_SECRET
npm install
npm run db:generate          # generate Prisma client
npm run db:migrate           # run migrations
npm run dev                  # starts on http://localhost:4000
```

### 3. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev                  # starts on http://localhost:5173
```

## API endpoints (foundation & Phase 2 auth)

| Method | Path | Description |
| --- | --- | --- |
| GET | /api/health | Server + DB health check |
| POST | /api/auth/register | Register a CUSTOMER account |
| POST | /api/auth/login | Login (ADMIN, PHOTOGRAPHER, CUSTOMER) |
| POST | /api/auth/logout | Revoke current JWT (`jti`) |
| GET | /api/auth/me | Get authenticated user & profile |
| POST | /api/auth/change-password | Change password & invalidate prior sessions |
| POST | /api/auth/forgot-password | Request single-use password reset token |
| POST | /api/auth/reset-password | Reset password & invalidate prior sessions |
| GET | /api/users/me | Get own profile (blocked until initial password change) |
| PATCH | /api/users/me | Update permitted own profile fields |

## Local development password recovery testing

When `NODE_ENV=development` and `MAIL_PROVIDER=dev_sink` (default in `.env.example`):

1. Call `POST /api/auth/forgot-password` with `{ "email": "..." }`.
2. The API always returns a generic `200 OK` message and never returns reset tokens in HTTP responses or console logs.
3. Inspect the gitignored local dev outbox file at `backend/tmp/mail-outbox/emails.jsonl` to retrieve the reset link/token and test `POST /api/auth/reset-password`.
4. In production (`NODE_ENV=production`), `dev_sink` is blocked; configure `MAIL_PROVIDER=webhook` with `MAIL_WEBHOOK_URL` and `MAIL_WEBHOOK_API_KEY`.

## Development milestones

- [x] Milestone 1 — Project foundation
- [x] Phase 1 — PostgreSQL 19 schema, migrations, and initial seed
- [x] Phase 2 — Core API infrastructure, authentication, password recovery, and RBAC
- [ ] Phase 3 — User management, services/packages, studio settings & bank accounts
