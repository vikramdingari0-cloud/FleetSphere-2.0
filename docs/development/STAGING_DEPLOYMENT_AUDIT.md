# FleetSphere 2.0 — Phase 8 Staging Deployment & Production Readiness Audit

**Audit Date:** 2026-12-06  
**Target Topology:** Vercel (Frontend SPA) + Render (Express 5 Modular Monolith API) + MongoDB Atlas (Replica Set) + S3-Compatible Object Storage

---

## 1. Deployment Artifacts Added & Hardened

| Artifact | Purpose | Status |
| :--- | :--- | :--- |
| [client/vercel.json](../../client/vercel.json) | SPA rewrite (`/(.*) -> /index.html`) + security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) | Created & Verified |
| [render.yaml](../../render.yaml) | Render Blueprint for `@fleetsphere/server` with `/api/v1/health/ready`, `NODE_ENV=production`, `STORAGE_PROVIDER=s3`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none` | Created |
| [client/vite.config.js](../../client/vite.config.js) | Manual Rollup chunk splitting (`vendor-react`, `vendor-forms`, `vendor-charts`, `vendor-maplibre`, main app `381.83 kB`) | Verified via `vite build` |
| [server/src/config/env.js](../../server/src/config/env.js) | Production boot guard rejecting weak/placeholder `JWT_*` secrets (`dev-`, `replace-with-`), identical access/refresh secrets, or incomplete `s3` credentials | Verified via live boot test |
| [server/src/app.js](../../server/src/app.js) | Split `/api/v1/health/live` (process liveness) & `/api/v1/health/ready` (MongoDB readiness) + configurable `ENABLE_SWAGGER` | Verified via `hardening.test.js` & smoke script |
| [server/src/server.js](../../server/src/server.js) | 10-second bounded graceful shutdown timer on `SIGINT`/`SIGTERM` | Updated |
| [scripts/staging-smoke.mjs](../../scripts/staging-smoke.mjs) | Automated staging verification for liveness, readiness, Helmet headers, and `401` auth gate | Verified against live `NODE_ENV=production` server |

---

## 2. Production Readiness Audit Checklist

### A. Security & Secrets
- **PASS**: `NODE_ENV=production` rejects `replace-with-` / `dev-` prefixes and secrets shorter than 32 characters (observed exit failure with explicit error message).
- **PASS**: `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` must be distinct in production.
- **PASS**: `helmet` suppresses `X-Powered-By` and enforces `X-Content-Type-Options: nosniff`.
- **PASS**: Cross-origin cookie requests validate `Origin` against `CLIENT_ORIGIN` (`verifyCookieOrigin`) and CORS rejects unknown origins with `403`.
- **PASS**: Audit logs and Pino logs redact `password`, `passwordHash`, `refreshToken`, `tokenHash`, `accessToken`, and `secret`.

### B. Persistence & Storage
- **PASS (with external prerequisite)**: S3 adapter (`@aws-sdk/client-s3`) fails fast in production if `STORAGE_PROVIDER=s3` is missing bucket/keys; if `STORAGE_PROVIDER=local` is used in production, server logs a warning requiring a persistent disk mount.
- **PASS (Verified on MongoDB Atlas)**: `connectDatabase` enforces `REQUIRE_MONGODB_TRANSACTIONS=true` in staging/production and detects replica-set support via `admin.command({ hello: 1 })`. Live read-only verification against Atlas (`dbName: fleetsphere2_0`) returned `connected: true`, `pingOk: true`, `transactionsSupported: true`, and `disconnectedCleanly: true`.

### C. Build & Runtime Verification (Observed Results)
1. **Production Secret Guard**: Blocked placeholder secret at startup (`Blocked weak prod secret...`) and enforces `COOKIE_SECURE=true` in staging/production and whenever `COOKIE_SAME_SITE=none`.
2. **Live MongoDB Atlas Verification (Read-Only)**:
   - `connectDatabase(env.MONGODB_URI, { requireTransactions: true })`: `connected: true`, `dbName: "fleetsphere2_0"`, `transactionsSupported: true`
   - `admin().command({ ping: 1 })`: `pingOk: true`
   - `disconnectDatabase()`: `disconnectedCleanly: true`
3. **Production Mode Staging Smoke (`NODE_ENV=production`, `PORT=5059`)**:
   - `GET /api/v1/health/live` -> `200` (Helmet headers verified)
   - `GET /api/v1/health/ready` -> `200` (`database: connected`)
   - `GET /api/v1/vehicles` -> `401`
   - `GET /api/v1/audit-logs` -> `401`
4. **ESLint**: `npm run lint --workspace=server` (0 errors), `npm run lint --workspace=client` (0 errors).
5. **Automated Tests**:
   - Server Vitest: 4 files, 21/21 tests passed (`env_and_transactions.test.js`, `auth_and_tenancy.test.js`, `fleet_workflows.test.js`, `hardening.test.js`).
   - Client Vitest: 1 file, 4/4 tests passed (`app.test.jsx`).
6. **Frontend Production Build (`npm run build --workspace=client`)**:
   - Succeeded cleanly in `18.92s–19.11s` with chunk-split bundles (`index`: `381.83 kB`, `vendor-react`: `88.04 kB`, `vendor-forms`: `151.81 kB`, `vendor-charts`: `406.83 kB`, `vendor-maplibre`: `1,054.11 kB`).

---

## 3. Staging Rollout Procedure (Vercel + Render + Atlas)

1. **Database (MongoDB Atlas)**: Provision M10+ or free-tier replica-set cluster, create database user, restrict IP/VPC access, copy SRV `MONGODB_URI`.
2. **Object Storage (S3 / R2 / Spaces)**: Create private bucket (no public ACL), issue scoped IAM credentials (`S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`).
3. **Backend (Render)**: Deploy using [render.yaml](../../render.yaml). Set `CLIENT_ORIGIN` to the Vercel staging URL, `MONGODB_URI`, and S3 credentials. Verify `/api/v1/health/ready` returns `200`.
4. **Frontend (Vercel)**: Connect repository with root directory `client` (or workspace build `npm run build --workspace=client` outputting `client/dist`). Set `VITE_API_BASE_URL=https://<render-api>/api/v1` and optional `VITE_MAP_STYLE_URL`.
5. **Post-Deploy Smoke Check**:
   ```bash
   API_BASE_URL=https://<render-api>/api/v1 node scripts/staging-smoke.mjs
   ```
6. **Seed Staging (Optional Demo Data)**: Run `npm run seed --workspace=server` once against staging DB, then rotate demo passwords before sharing externally.

---

## 4. Remaining External Deployment Dependencies

- Live MongoDB Atlas replica-set connectivity and transaction support (`dbName: fleetsphere2_0`) have been verified via read-only smoke testing.
- Actual live cloud deployment to Vercel, Render, and S3 object storage has not yet been executed from this local workspace.
- Map tiles (`VITE_MAP_STYLE_URL`), routing API (`ROUTING_PROVIDER`), and SMTP email (`SMTP_HOST`) remain optional credentialed integrations documented in [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md).
