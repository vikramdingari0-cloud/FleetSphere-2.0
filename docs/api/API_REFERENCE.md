# FleetSphere 2.0 — REST API Reference

Base URL: `/api/v1`  
Interactive OpenAPI Docs: `/api/v1/docs` | OpenAPI JSON: `/api/v1/openapi.json`

## Standard Response Envelopes

Success:
```json
{
  "success": true,
  "data": {},
  "meta": { "page": 1, "limit": 20, "total": 100, "totalPages": 5 }
}
```

Error:
```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Human-readable explanation",
    "correlationId": "uuid",
    "details": []
  }
}
```

## Endpoints

| Prefix | Capabilities | Key Rules |
| :--- | :--- | :--- |
| `/auth` | `POST /login`, `/refresh`, `/logout`, `/logout-all`, `/forgot-password`, `/reset-password`, `/change-password`, `GET /me`, `GET/DELETE /sessions` | Refresh cookie rotation + reuse theft detection + Origin CSRF validation |
| `/organizations` | `GET /`, `GET /:id`, `POST /`, `PATCH /:id` | `SUPER_ADMIN` only for creation/updates |
| `/branches` | `GET /`, `GET /:id`, `POST /`, `PATCH /:id` | Organization-scoped; `BRANCH_MANAGER` locked to own branch |
| `/users` | `GET /`, `GET /:id`, `POST /`, `PATCH /:id`, `PATCH /me/profile` | Role & branch validation; deactivating revokes active refresh sessions |
| `/vehicles` | `GET /`, `GET /:id`, `GET /:id/history`, `POST /`, `PATCH /:id`, `POST /:id/status` | Lifecycle state machine (`VEHICLE_TRANSITIONS`), active trip protection |
| `/drivers` | `GET /`, `GET /:id`, `GET /:id/history`, `POST /`, `PATCH /:id` | License class compatibility & expiry eligibility validation |
| `/assignments` | `GET /`, `GET /:id`, `POST /`, `POST /:id/cancel` | `Idempotency-Key` supported; deterministic lock + optimistic lease + transaction prevents double-booking |
| `/trips` | `GET /`, `GET /:id`, `POST /`, `POST /:id/start`, `POST /:id/events`, `POST /:id/complete`, `POST /:id/cancel`, `POST /:id/adjust` | `Idempotency-Key` on start/complete; server-computed `actualDistanceKm = endOdometer - startOdometer` |
| `/maps` | `GET /config`, `GET /fleet-positions`, `POST /route` | Adapter-driven; never fabricates GPS or routes when unconfigured |
| `/fuel` | `GET /`, `GET /efficiency/:vehicleId`, `POST /` | `Idempotency-Key`; chronological odometer validation & duplicate guard |
| `/maintenance` | `GET /`, `GET /reminders`, `POST /`, `POST /:id/start`, `POST /:id/complete` | Active trip conflict guard; locks vehicle in `MAINTENANCE` and restores eligibility on completion |
| `/incidents` | `GET /`, `GET /:id`, `POST /`, `PATCH /:id` | Severity triage, investigator assignment, mandatory resolution notes |
| `/expenses` | `GET /`, `GET /:id`, `POST /`, `POST /:id/review` | `Idempotency-Key`; Finance-only decision, self-approval blocked, immutable post-decision |
| `/documents` | `GET /`, `POST /`, `GET /:id/download`, `DELETE /:id` | Magic-byte validation (`file-type`), local/S3 storage, audit-logged downloads |
| `/analytics` | `GET /overview`, `GET /reports?format=json\|csv` | Pure MongoDB aggregations with documented methodology |
| `/notifications` | `GET /`, `PATCH /:id/read`, `POST /mark-all-read` | User-scoped alerts with unread counts |
| `/audit-logs` | `GET /` | Immutable audit trail with sensitive field redaction |
