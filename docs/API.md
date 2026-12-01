# WebIntentOS REST API Reference

Base URL: `http://127.0.0.1:5000/api`
All endpoints except `/health`, `/auth/login`, and `/auth/demo-accounts` require `Authorization: Bearer <jwt>`.

## Authentication
- `POST /api/auth/login` — Authenticate `{ email, password }`, returns JWT + user + permissions.
- `GET /api/auth/me` — Return active authenticated user profile.
- `GET /api/auth/demo-accounts` — List seeded demo personas.

## AI Intent & Workflow Engine
- `POST /api/intent/execute` — Interpret request, compute shortest valid workflow, enforce RBAC, execute, and verify. Body: `{ request, sessionId, idempotencyKey? }`.
- `POST /api/intent/:workflowId/clarify` — Resume a `WAITING_FOR_INPUT` workflow with `{ selectedValue }`.
- `POST /api/intent/:workflowId/approve` — Approve or reject a `WAITING_FOR_APPROVAL` mutation `{ approved: boolean }`.
- `GET /api/intent/actions` — Inspect the registered backend Action Registry.
- `GET /api/intent/session/:sessionId` — Inspect isolated session context for the active user.

## Operations Modules
- `GET/POST /api/products`, `PATCH/DELETE /api/products/:productId`, `PATCH /api/products/:productId/stock`, `GET /api/products/export`
- `GET/POST /api/customers`, `GET /api/customers/export`
- `GET /api/orders`, `PATCH /api/orders/:orderId/status`, `GET /api/orders/export`
- `GET /api/payments`, `GET /api/payments/:paymentId/investigate`, `GET /api/payments/export`
- `GET /api/analytics/overview`
- `GET /api/reports`, `POST /api/reports/generate`, `GET /api/reports/:reportId/download`

## Governance & System
- `GET /api/governance/workflows`, `GET /api/governance/workflows/:workflowId`
- `GET /api/governance/audit`
- `GET/POST /api/governance/users`, `PATCH /api/governance/users/:userId`
- `GET /api/governance/permissions`, `POST /api/governance/permissions/simulate`
- `GET/PATCH /api/governance/settings`, `POST /api/governance/settings/reset-demo`
- `GET /api/governance/search?q=...`
