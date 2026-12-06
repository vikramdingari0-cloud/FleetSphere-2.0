# FleetSphere 2.0 — System Architecture

> This document separates **Architectural Specification** (target design contracts) from **Implemented Code** (currently built and verified in this repository).

---

## 1. Architectural Style & Stack

- **Architectural Pattern**: Modular Monolith (no premature microservices).
- **Stack**: MERN with pure JavaScript ES Modules (`"type": "module"`, zero TypeScript).
  - **Frontend (`client/`)**: React 19 + Vite, React Router, Tailwind CSS v4, TanStack Query, React Hook Form + Zod, Recharts, MapLibre GL JS, Axios.
  - **Backend (`server/`)**: Node.js 24, Express 5, Mongoose 8 / MongoDB 8.2, Zod validation, Helmet, Pino structured logging, Swagger/OpenAPI.
  - **Shared (`shared/constants.js`)**: Canonical roles, state machines, license compatibility matrix, and approved color palette (`Cream`, `Crimson`, `Black`).

---

## 2. Assignment Concurrency & Reservation Strategy

### Architectural Specification
- **Interval Boundaries**: Half-open schedule windows `[startTime, endTime)`. Two schedules `[startA, endA)` and `[startB, endB)` conflict if and only if `startA < endB && endA > startB`. Back-to-back schedules (`09:00–10:00` and `10:00–11:00`) do not overlap.
- **Multi-Layer Concurrency Control**:
  1. **Deterministic Sorted Mutex (`withResourceLocks`)**: Serializes concurrent requests targeting the same `vehicle:<id>` and `driver:<id>` inside a single Node instance (sorted lock order prevents deadlocks).
  2. **MongoDB Snapshot Transactions (`withTransaction`)**: Executes eligibility checks, conflict queries, optimistic version increments, and assignment creation inside a `ClientSession` transaction with automatic retry (up to 3 attempts) on `TransientTransactionError` / `WriteConflict` when running on a replica set (MongoDB Atlas).
  3. **Optimistic Lease Versioning (`reservationVersion`)**: Both `Vehicle` and `Driver` carry `reservationVersion`. Inside the reservation transaction, `findOneAndUpdate({ _id, reservationVersion }, { $inc: { reservationVersion: 1 } })` forces an immediate conflict across concurrent processes even before the assignment document is committed.

### Implemented Code
- Implemented in `server/src/utils/lock.js`, `server/src/database/connection.js`, `server/src/modules/vehicles/vehicle.model.js`, `server/src/modules/drivers/driver.model.js`, and `server/src/modules/assignments/assignment.service.js`.
- Tested with concurrent `Promise.all` competing assignment requests in `server/tests/fleet_workflows.test.js`.

---

## 3. Authentication Security & Session Lifecycle

### Architectural Specification
- **Token Architecture**: Short-lived JWT access tokens (`15m` default, returned in JSON body and held in memory on the frontend) paired with opaque 48-byte refresh tokens stored in `httpOnly` cookies (`path: /api/v1/auth`).
- **Refresh-Token Family Tracking & Reuse Detection**: Every login establishes a `familyId`. Refresh tokens are SHA-256 hashed before persistence (`RefreshToken` model). Each `/auth/refresh` call rotates to a new token (`revokedReason: 'ROTATED'`, `replacedByTokenHash`). Presentation of any previously rotated/revoked token revokes the entire `familyId` (`revokedReason: 'REUSE_DETECTED'`) and writes an `AUTH_REFRESH_REUSE_DETECTED` audit record.
- **Concurrent Refresh Handling**:
  - Backend serializes `/auth/refresh` requests per incoming token hash via `withResourceLocks(['refresh:' + tokenHash])`.
  - Frontend Axios response interceptor coalesces parallel `401` responses behind a single in-flight refresh promise so the browser never dispatches duplicate refresh rotations simultaneously.
- **Cookie & CSRF Protection**:
  - Cookies use `httpOnly: true`, `SameSite` (`lax` in dev, `none` + `secure: true` for cross-origin production TLS), and `Secure` configurable via `COOKIE_SECURE`.
  - `verifyCookieOrigin` middleware validates the HTTP `Origin` header on cookie-authenticated endpoints (`/auth/refresh`, `/auth/logout`) against the `CLIENT_ORIGIN` allowlist.

### Implemented Code
- Implemented in `server/src/modules/auth/auth.service.js`, `server/src/modules/auth/auth.routes.js`, `server/src/modules/auth/refreshToken.model.js`, and `server/src/middleware/csrfOrigin.js`.
- Frontend Axios refresh coalescing planned for Phase 1 (`client/src/services/api.js`).

---

## 4. Multi-Tenancy & Five-Role RBAC Matrix

### Architectural Specification
Every tenant-owned collection carries `organizationId` (and `branchId` for branch-scoped entities). Client-supplied `organizationId`, `branchId`, `role`, or ownership claims are never trusted as authority; scope is derived from `req.user` (`resolveScope`, `buildScopeFilter`, `assertRecordScope`).

| Role | Org Scope | Branch Scope | Ownership & Permitted Capabilities |
| :--- | :--- | :--- | :--- |
| `SUPER_ADMIN` | Platform-wide (all orgs, optional filter) | Optional filter | Orgs, branches, users, roles/permissions, platform reports, audit monitoring, override controls |
| `FLEET_MANAGER` | Locked to own `organizationId` | All branches in org (optional filter) | Org vehicles, drivers, assignments, trips, maintenance, incidents, fuel, documents, analytics, audit logs |
| `BRANCH_MANAGER` | Locked to own `organizationId` | Locked to own `branchId` | Branch vehicles, drivers, assignments, trips, maintenance, incidents, branch reports, branch audit logs |
| `DRIVER` | Locked to own `organizationId` | Locked to own `branchId` | Own profile, assigned vehicles, assigned trips (`start`, `events`, `complete`), fuel/expense/incident submissions |
| `FINANCE_OFFICER` | Locked to own `organizationId` | All branches in org (optional filter) | Expense review/approval/rejection (self-approval blocked), fuel/maintenance expenditure, financial reports |

### Implemented Code
- Implemented in `server/src/utils/scope.js`, `server/src/middleware/auth.js`, and enforced across all module services/routes.
- Cross-organization and cross-branch negative isolation tests implemented in `server/tests/auth_and_tenancy.test.js`.

---

## 5. Storage & Document Security

### Architectural Specification
- **Adapters**: `local` filesystem (`server/uploads`) for development; S3-compatible object storage (`@aws-sdk/client-s3`) required for stateless/production deployments (`STORAGE_PROVIDER=s3`).
- **Validation**: Enforced upload limit (`MAX_UPLOAD_MB`, default `10 MB`) via Multer memory storage plus magic-byte inspection via `file-type` (`application/pdf`, `image/png`, `image/jpeg`, `image/webp`) and strict UTF-8 markup rejection for `.csv`/`.txt`.
- **Download Authorization & Rollback**: `GET /documents/:id/download` verifies authentication, organization/branch scope, and driver ownership before streaming with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`, while recording `DOCUMENT_ACCESSED`. Failed metadata inserts automatically roll back the stored blob.

### Implemented Code
- Implemented in `server/src/utils/storage.js`, `server/src/modules/documents/*`.

---

## 6. API Standards, Idempotency & OpenAPI

### Architectural Specification
- **Envelopes**:
  - Success: `{ success: true, data, meta? }`
  - Error: `{ success: false, error: { code, message, correlationId, details? } }`
- **Pagination, Filtering & Sorting**: Standardized via `paginationQuerySchema` (`page`, `limit <= 100`, `sortBy` allowlist, `sortOrder`, `search`) and `sendPaginated`.
- **Idempotency**: Critical mutating POST endpoints (`POST /assignments`, `POST /trips/:id/start`, `POST /trips/:id/complete`, `POST /expenses`, `POST /fuel`) support an `Idempotency-Key` header backed by `IdempotencyRecord` (24-hour TTL index). Replays return the original status code and payload with `X-Idempotent-Replay: true`.
- **Documentation**: OpenAPI 3.0.3 JSON served at `/api/v1/openapi.json` and interactive Swagger UI at `/api/v1/docs`.

### Implemented Code
- Implemented in `server/src/utils/errors.js`, `server/src/utils/pagination.js`, `server/src/middleware/idempotency.js`, `server/src/middleware/idempotency.model.js`, `server/src/config/openapi.js`, and `server/src/app.js`.

---

## 7. Database Design, Indexes & Retention

### Architectural Specification
- **Collections (17)**: `organizations`, `branches`, `users`, `vehicles`, `drivers`, `assignments`, `trips`, `tripEvents`, `fuelRecords`, `maintenanceRecords`, `incidents`, `expenses`, `documents`, `notifications`, `auditLogs`, `refreshTokens`, `idempotencyRecords`, `jobExecutions`.
- **Compound & Unique Indexes**:
  - `organizations`: unique `code`
  - `branches`: unique `(organizationId, code)`
  - `users`: unique `email`; `(organizationId, role, isActive)`; `(organizationId, branchId, isActive)`
  - `vehicles`: unique `(organizationId, registrationNumber)`; `(organizationId, branchId, status)`
  - `drivers`: unique `(organizationId, employeeCode)`, unique `(organizationId, licenseNumber)`; `(organizationId, branchId, employmentStatus)`
  - `assignments`: `(organizationId, vehicleId, status, startTime, endTime)`; `(organizationId, driverId, status, startTime, endTime)`
  - `trips`: unique `(organizationId, tripReference)`; `(organizationId, branchId, status)`; `(organizationId, plannedCompletionAt, status)`
  - `fuelRecords`: `(organizationId, vehicleId, fueledAt)`; `(organizationId, branchId, fueledAt)`
  - `expenses`: `(organizationId, status, expenseDate)`; `(organizationId, branchId, category, expenseDate)`
  - `refreshTokens` & `idempotencyRecords`: MongoDB TTL expiration indexes on `expiresAt`.
- **Deletion & Immutability Policies**:
  - `AuditLog`: Mongoose `pre` hooks block `updateOne`, `updateMany`, `findOneAndUpdate`, `deleteOne`, `deleteMany`, `findOneAndDelete`.
  - `Vehicle` / `Driver` / `Organization` / `Branch` / `User`: Use lifecycle status transitions (`RETIRED`, `INACTIVE`, `TERMINATED`, `isActive: false`) instead of destructive cascading deletes that would orphan financial and trip history.
  - `Expense` / `Trip`: Finalized records (`APPROVED`, `REJECTED`, `COMPLETED`) cannot be silently overwritten; completed trips support only append-only `adjustments` by authorized managers.

### Implemented Code
- All Mongoose schemas, indexes, and hooks implemented under `server/src/modules/*`, `server/src/middleware/idempotency.model.js`, and `server/src/jobs/jobExecution.model.js`.

---

## 8. Auditability & Observability

### Architectural Specification
- **Correlation IDs**: `requestContextMiddleware` reads or generates `X-Request-Id` on every request, attaches `req.correlationId`, sets response header `X-Request-Id`, and emits structured Pino JSON logs with method, path, statusCode, durationMs, and userId.
- **Redaction**: Both Pino logger (`redact.paths`) and `auditLog.service.js` (`scrubSensitive`) redact passwords, hashes, JWTs, refresh tokens, and reset tokens.
- **Health Checks**: `GET /api/v1/health` checks live `mongoose.connection.readyState === 1` (`200` healthy / `503` degraded).

### Implemented Code
- Implemented in `server/src/middleware/requestContext.js`, `server/src/utils/logger.js`, `server/src/modules/auditLogs/*`, and `server/src/app.js`.

---

## 9. Background Jobs & Reliability

### Architectural Specification
- Asynchronous maintenance/expiry sweeps execute through `runJobWithRetry(jobName, workFn, { maxAttempts, backoffMs })` with:
  - Mutex lock (`job:<jobName>`) preventing overlapping runs.
  - Persisted `JobExecution` ledger (`RUNNING`, `COMPLETED`, `FAILED`, attempt count, timestamps, error message).
  - Exponential backoff retries before surfacing failure logs.
- Optional external queue (e.g., BullMQ + Redis) is deliberately deferred until multi-worker horizontal job scaling is required.

### Implemented Code
- Implemented in `server/src/jobs/jobExecution.model.js`, `server/src/jobs/jobRunner.js`, `server/src/jobs/expiryReminderJob.js`, and scheduled in `server/src/server.js`.

---

## 10. Deployment Architecture

### Architectural Specification
- **Development**: Local Vite dev server (`5173`) + Express (`5000`) + local MongoDB (`27017`) + local `server/uploads`.
- **Staging / Production**:
  - Frontend on **Vercel** (`VITE_API_BASE_URL`, `VITE_MAP_STYLE_URL`).
  - Backend on **Render** (`NODE_ENV=production`, explicit `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none`, `CLIENT_ORIGIN`, `STORAGE_PROVIDER=s3` + S3 bucket credentials, `SMTP_*`).
  - Database on **MongoDB Atlas** (replica set enabling multi-document transactions).

### Implemented Code
- Environment validation (`server/src/config/env.js`) blocks production boot with default dev secrets and logs a warning if `STORAGE_PROVIDER=local` in production.
- Deployment templates and `.env.example` files configured for `server/` and `client/`.
