# FLEETSPHERE 2.0 — Move With Precision

Enterprise **Fleet, Driver, Trip, Maintenance, Geospatial, and Financial Operations Management System** built on a pure JavaScript ES Modules MERN Modular Monolith.

---

## Architecture & Tech Stack

- **Frontend (`client/`)**: React 19, Vite, JavaScript ESM, React Router v7, Tailwind CSS v4, TanStack Query, React Hook Form + Zod, Recharts, MapLibre GL JS, Axios (with single-flight silent refresh coalescing).
- **Backend (`server/`)**: Node.js, Express 5, JavaScript ESM, MongoDB + Mongoose 8, JWT access tokens + `httpOnly` rotating refresh token families, Zod validation, Helmet, CORS allowlist, Origin CSRF protection, Pino structured logging with redaction, Idempotency-Key persistence, and Swagger/OpenAPI 3.0.3.
- **Shared (`shared/`)**: Canonical enumerations, lifecycle state transitions, license compatibility matrix, and approved design palette tokens (`Cream #F6F0E7`, `Crimson #B91F35`, `Black #151515`).

See [System Architecture](docs/architecture/SYSTEM_ARCHITECTURE.md), [API Reference](docs/api/API_REFERENCE.md), and [Known Limitations](docs/development/KNOWN_LIMITATIONS.md).

---

## Project Structure

```text
FleetSphere-2.0/
  client/          # React 19 + Vite SPA (25 pages, 5 role dashboards)
  server/          # Express 5 + Mongoose modular monolith (17 domain modules)
  shared/          # Shared constants & state machines
  docs/            # Architecture, API, roadmap, progress & limitations
  tests/e2e/       # Playwright end-to-end browser verification
  package.json     # npm workspaces orchestrator
```

---

## Quick Start (Local Development)

### 1. Prerequisites
- Node.js 20+ (verified on Node v24.15.0)
- MongoDB Server running locally on `mongodb://127.0.0.1:27017` (or MongoDB Atlas URI)

### 2. Environment Configuration
Copy environment templates if customizing settings (sensible dev defaults exist in `server/src/config/env.js`):
- `server/.env.example` -> `server/.env`
- `client/.env.example` -> `client/.env`

### 3. Install & Seed Sample Data
```bash
npm install
npm run seed
```

Seeded demo accounts (password: `FleetSphere@2026`):
- **Super Admin**: `admin@fleetsphere.io`
- **Fleet Manager**: `fleet@apexlogistics.io`
- **Branch Manager (SFO)**: `branch.sfo@apexlogistics.io`
- **Driver**: `driver.devon@apexlogistics.io`
- **Finance Officer**: `finance@apexlogistics.io`

### 4. Run Development Servers
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/v1`
- Interactive Swagger Docs: `http://localhost:5000/api/v1/docs`

---

## Verification & Testing

```bash
# Lint server & client
npm run lint

# Run backend integration & hardening tests + frontend React Testing Library tests
npm run test

# Run Playwright End-to-End browser suite
npm run test:e2e

# Build production frontend bundle
npm run build
```

---

## Deployment Preparation

- **Frontend (Vercel)**: Build command `npm run build --workspace=client`, output `client/dist`. Configure `VITE_API_BASE_URL` and optional `VITE_MAP_STYLE_URL`.
- **Backend (Render)**: Start command `npm run start --workspace=server`. Require `NODE_ENV=production`, strong `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none`, `CLIENT_ORIGIN`, `MONGODB_URI` (MongoDB Atlas replica set), and `STORAGE_PROVIDER=s3` with S3-compatible bucket credentials.
