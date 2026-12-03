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

## API endpoints (foundation)

| Method | Path         | Description              |
|--------|--------------|--------------------------|
| GET    | /api/health  | Server + DB health check |

## Development milestones

- [x] Milestone 1 — Project foundation
- [ ] Milestone 2 — Authentication (register / login / JWT)
- [ ] Milestone 3 — User management (ADMIN)
- [ ] Milestone 4 — Booking management
- [ ] Milestone 5 — Payment (bank transfer + receipt upload)
- [ ] Milestone 6 — Photo gallery delivery
- [ ] Milestone 7 — Reports and dashboard
