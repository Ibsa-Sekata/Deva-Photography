# Deva Photography Studio Management System (PSMS) — Deployment Guide

This guide covers building, configuring, and operating the PSMS backend (`backend/`) and frontend (`frontend/`) in a production environment.

> **Security Rule:** Never store actual passwords, JWT secrets, API keys, or database credentials in version control. Use environment variables or a secret manager on the host.

---

## 1. Prerequisites

- **Node.js:** v20 LTS or v22+
- **PostgreSQL:** 16–19 (verified against PostgreSQL 19)
- **Reverse Proxy / TLS:** Nginx, Caddy, or a managed cloud load balancer terminating HTTPS (`443`)
- **Persistent Disk Storage:** Mounted directory outside the public web root for private receipts, expense vouchers, and photography assets (`UPLOAD_DIR`)

---

## 2. Production Environment Configuration

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and replace every placeholder:

1. **Generate a strong `JWT_SECRET` (minimum 64 characters):**
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```
   Startup fails automatically if `NODE_ENV=production` still contains the example placeholder or fewer than 32 characters.
2. **Database connection (`DATABASE_URL`):**
   ```env
   DATABASE_URL="postgresql://psms_user:STRONG_PASSWORD@db-host:5432/psms_db?sslmode=require"
   ```
3. **Production Server & Proxy:**
   ```env
   NODE_ENV=production
   PORT=4000
   TRUST_PROXY=1
   CORS_ORIGIN="https://studio.yourdomain.com"
   APP_BASE_URL="https://studio.yourdomain.com"
   STUDIO_TIMEZONE="Africa/Addis_Ababa"
   ```
   - `CORS_ORIGIN` accepts a single HTTPS origin or a comma-separated list.
   - `TRUST_PROXY=1` ensures `express-rate-limit` and `audit_logs.ip_address` read the real client IP from `X-Forwarded-For` behind Nginx.
4. **Password Reset Mailer:**
   - `MAIL_PROVIDER=dev_sink` is **blocked** when `NODE_ENV=production`.
   - Set `MAIL_PROVIDER="webhook"`, `MAIL_WEBHOOK_URL`, and `MAIL_WEBHOOK_API_KEY` (or `"disabled"` if password resets are handled out-of-band).
5. **Private File Storage (`UPLOAD_DIR`):**
   - Point `UPLOAD_DIR` to an absolute persistent directory outside the public static root (e.g., `/var/lib/deva-psms/uploads`) so receipts and original/preview/final photos can only be downloaded through authorized backend endpoints.

### Frontend (`frontend/.env.production`)

- If serving frontend static files and proxying `/api` on the same HTTPS domain (recommended), set `VITE_API_URL="/api"`.
- If hosting the frontend on a separate origin (e.g. `https://app.yourdomain.com` -> `https://api.yourdomain.com/api`), set `VITE_API_URL="https://api.yourdomain.com/api"` and add `https://app.yourdomain.com` to backend `CORS_ORIGIN`.

---

## 3. Database Migration & Safe Initial Seeding

Run migrations **before** starting the production server:

```bash
cd backend
npm ci
npx prisma generate
npx prisma migrate deploy
npx prisma migrate status
```

### Safe Initial Seed

`npm run db:seed` (`prisma/seed.ts`) is strictly idempotent:
- Inserts default `studio_settings` **only if none exist**.
- Creates the initial `ADMIN` user (`mustChangePassword = true`) **only if zero `ADMIN` users exist** in `users`.
- **Never** overwrites existing studio settings, users, bookings, or financial records.

To run on a brand-new empty production database:

```bash
cd backend
SEED_ADMIN_EMAIL="admin@yourdomain.com" SEED_ADMIN_PASSWORD="INITIAL_TEMP_PASSWORD" npm run db:seed
```

Sign in immediately after deployment and complete the forced password change on `/change-password`.

---

## 4. Building and Starting the Application

### Backend Build & Start

```bash
cd backend
npm run typecheck
npm run build
npm start
```

- `npm start` executes `node dist/index.js` cleanly with `SIGINT`/`SIGTERM` graceful Prisma shutdown.
- Run under **PM2**, **systemd**, or a container orchestrator (`Restart=always`).

### Frontend Build & Hosting

```bash
cd frontend
npm ci
npm run typecheck
npm run build
```

Serve `frontend/dist/` via Nginx (or Cloudflare/Netlify/S3+CloudFront) with SPA fallback routing and `/api` proxying:

```nginx
server {
    listen 443 ssl http2;
    server_name studio.yourdomain.com;

    # TLS certificates managed by Certbot / Let's Encrypt
    ssl_certificate     /etc/letsencrypt/live/studio.yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/studio.yourdomain.com/privkey.pem;

    client_max_body_size 55M;

    root /var/www/deva-psms/frontend/dist;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:4000/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

> Redirect HTTP port `80` permanently (`301`) to `https://$host$request_uri`. HTTPS is mandatory in production to protect JWT bearer tokens, uploaded bank transfer receipts, and private photo streams.

---

## 5. Health Check, Logging, and Monitoring

- **Health Endpoint:** `GET /api/health` executes `SELECT 1` against PostgreSQL:
  - Returns **HTTP `200`** (`status: "ok", database: "connected"`) when healthy.
  - Returns **HTTP `503`** (`status: "degraded", database: "unreachable"`) if PostgreSQL is down, allowing uptime probes and load balancers to detect outages automatically.
- **Logs & Error Monitoring:**
  - Backend logs HTTP requests via `morgan` and unexpected `500` errors via `console.error('[ERROR]', message)` without exposing stack traces or DB internals to clients.
  - Ship stdout/stderr logs from PM2/systemd to centralized log storage (e.g., Loki, CloudWatch, or journald) and alert on HTTP `5xx` or `/api/health` `503` responses.

---

## 6. Backup and Restore Procedure

Back up **both** PostgreSQL and `UPLOAD_DIR` on a daily schedule (and before every migration):

### Database Backup (`pg_dump`)

```bash
pg_dump --format=custom --no-owner --file="psms_backup_$(date +%F_%H%M).dump" "$DATABASE_URL"
```

### Private File Storage Backup

```bash
tar -czf "psms_uploads_$(date +%F_%H%M).tar.gz" -C /var/lib/deva-psms uploads
```

### Restore Procedure (Non-Production / Disaster Recovery)

```bash
pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" psms_backup_YYYY-MM-DD_HHMM.dump
tar -xzf psms_uploads_YYYY-MM-DD_HHMM.tar.gz -C /var/lib/deva-psms
```
