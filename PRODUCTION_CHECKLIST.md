# Deva Photography PSMS — Production Deployment Checklist

Complete every item below before and immediately after deploying to production.

---

## Pre-Deployment Checklist

- [ ] **Environment Secrets:** `backend/.env` created with a unique, cryptographically random `JWT_SECRET` (64+ chars), strong `DATABASE_URL` credentials (`?sslmode=require`), and `NODE_ENV=production`.
- [ ] **No Placeholder Secrets:** Verified `JWT_SECRET`, `SEED_ADMIN_PASSWORD`, and `MAIL_WEBHOOK_API_KEY` do not contain example strings.
- [ ] **CORS & Proxy:** `CORS_ORIGIN` and `APP_BASE_URL` match the exact HTTPS production domain; `TRUST_PROXY=1` is set if behind Nginx/load balancer.
- [ ] **Mailer Provider:** `MAIL_PROVIDER` is set to `webhook` (with valid URL/API key) or `disabled` (`dev_sink` is prohibited in production).
- [ ] **HTTPS / TLS:** SSL certificate active on HTTPS port `443` with HTTP port `80` redirecting to HTTPS; `client_max_body_size` set to `55M` in reverse proxy to support configured photo/receipt upload limits.
- [ ] **Private Storage:** `UPLOAD_DIR` points to a persistent, non-public directory with OS read/write permissions for the Node.js service user only.
- [ ] **Pre-Migration Backup:** Fresh `pg_dump` backup taken before running schema migrations on any existing database.
- [ ] **Database Migrations & Client:** `npx prisma validate`, `npx prisma migrate deploy`, `npx prisma migrate status`, and `npx prisma generate` succeeded with zero pending migrations.
- [ ] **Quality Gates:** Backend `npm run typecheck`, `npm run build`, `npm test`, and frontend `npm run typecheck`, `npm run build` all passed with exit code `0`.

---

## Post-Deployment Verification Checklist

- [ ] **Health Check:** `GET https://studio.yourdomain.com/api/health` returns HTTP `200` with `"database": "connected"`.
- [ ] **Initial Admin Login:** On a fresh database, signed in with the seeded Admin account, confirmed redirect to `/change-password`, changed the temporary password, and verified old session rejection.
- [ ] **Studio Settings & Bank Accounts:** Verified `Studio Settings` (`currencyCode`, `depositPercentage`, `maxReceiptSizeMb`, `includedRevisionRounds`) and configured active official bank accounts on `/admin/bank-accounts`.
- [ ] **RBAC Smoke Check:** Verified unauthenticated requests to `/api/admin/audit-logs`, `/api/admin/reports/overview`, and `/api/admin/expenses` return `401`, and `CUSTOMER` / `PHOTOGRAPHER` logins cannot access Admin routes (`403`).
- [ ] **Upload & Download Check:** Verified receipt upload + protected receipt download (`200` for Admin/owner, `403` for others) writes to `UPLOAD_DIR` outside the web root.
- [ ] **Exports & Audit Trail:** Verified `/admin/reports` CSV and PDF exports download cleanly and `/admin/audit-logs` records post-deployment admin actions with redacted secrets.
- [ ] **Automated Backups & Alerts:** Confirmed scheduled `pg_dump` + `UPLOAD_DIR` archive jobs and `/api/health` uptime monitoring (`503` alert) are active.
