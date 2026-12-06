# FleetSphere 2.0 — Known Limitations & External Dependencies

This document tracks features that depend on external credentials, deployment environment capabilities, or intentionally scoped boundaries.

## External Credential Dependencies
1. **Map Tiles & Routing (`MAP_STYLE_URL`, `VITE_MAP_STYLE_URL`, `ROUTING_PROVIDER`, `ROUTING_API_KEY`)**
   - MapLibre GL JS and the backend routing adapter require a valid tile style URL and routing service endpoint/key (e.g., OSRM, OpenRouteService, Mapbox, or MapTiler).
   - When unconfigured, FleetSphere displays an explicit configuration banner on the Map/Trip views and keeps all fleet, trip, and dispatch operations fully functional without fabricating GPS coordinates, routes, or ETAs.
2. **Live Vehicle Telemetry**
   - FleetSphere does not simulate or invent live GPS pings. Vehicle positions appear on the map only from genuine stored trip/checkpoint/depot coordinates or configured telematics integrations.
3. **S3-Compatible Object Storage (`S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`)**
   - In development or when S3 credentials are absent, document uploads use the authenticated local disk adapter (`server/uploads`) with magic-byte validation (`file-type`) and strict authorization checks on download.
   - **Production Requirement**: Production deployments on ephemeral hosts (e.g., Render) must configure `STORAGE_PROVIDER=s3` with S3-compatible credentials or attach a persistent disk; otherwise uploaded files will not survive container restarts.
4. **SMTP Email Delivery (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`)**
   - Password reset tokens and email alerts use Nodemailer when SMTP is configured. In unconfigured local/test environments, reset tokens are persisted and tested without transmitting external emails.

## Database Transactions & Horizontal Scaling
- **Standalone vs Replica Set MongoDB**: MongoDB multi-document transactions (`ClientSession`) require a replica set (verified live against MongoDB Atlas `fleetsphere2_0` with `transactionsSupported: true`). In staging and production (`REQUIRE_MONGODB_TRANSACTIONS=true`), startup fails cleanly if the connected server does not support transactions. In local development/test (`REQUIRE_MONGODB_TRANSACTIONS=false`), standalone `mongod` falls back to `work(null)` paired with `withResourceLocks` and optimistic `reservationVersion` atomic updates.
- **In-Process Job Scheduler**: The `expiryReminderSweep` periodic timer runs inside the Express process with persisted `JobExecution` records and exponential-backoff retries (`runJobWithRetry`). Multi-replica production deployments should either run a dedicated cron trigger or add distributed locking if multiple API replicas run simultaneously.
