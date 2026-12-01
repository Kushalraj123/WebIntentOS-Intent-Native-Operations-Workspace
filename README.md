# WebIntentOS — Intent-Based Web Navigation

> **"Stop navigating websites. Start achieving goals."**
> SpectoV National Hackathon 2026 • Problem Statement: `SNH-WD-05` (Web Development Track)

**Live Frontend:** [https://web-intent-os.vercel.app](https://web-intent-os.vercel.app)

WebIntentOS is an intent-native operations workspace where users express business objectives in natural language and a deterministic **Shortest-Valid-Workflow Engine** compiles, permission-validates, executes, verifies, and audits the lowest-cost valid workflow on real MongoDB state — side-by-side with a full 14-module traditional SaaS operations interface.

---

## Key Capabilities & Competitive Differentiators

1. **Deterministic Shortest-Valid-Workflow Engine (`server/src/engine/planner.ts`)**
   - Models an extensible **Action Registry** (`server/src/engine/registry.ts`) with **23 governed actions** across Products, Payments, Orders, Customers, Reports, and Session Context. Every action declares Zod input schemas, capability `preconditions`, semantic `produces`, explicit `dependencies`, RBAC `requiredPermissions`, `riskLevel`, `estimatedTimeMs`, `resourceWeight`, `execute()`, and `verify()`.
   - Uses backward goal-relevance pruning and capability-state search to enumerate valid workflows and select the minimum-cost valid workflow under configurable weights (`actionCount`, `executionTime`, `risk`, `resourceUsage`).
   - Displays a **Shortest Workflow Proof** comparing the selected workflow against a measured unoptimized valid baseline, listing excluded redundant steps and formal step-by-step precondition/RBAC validity.

2. **AI Intent Engine (`server/src/engine/intentEngine.ts`)**
   - Extracts `goal`, `entities`, `conditions`, `dateRange`, `requiredData`, `outputFormat`, `missingInformation`, `potentialRisks`, and `confidence` into Zod-validated JSON (`InterpretedIntentSchema`).
   - Supports **Gemini / OpenAI structured JSON output** when API keys are configured, and transparently falls back to an honest, clearly labeled **Deterministic Demo Mode** when unconfigured.
   - AI never runs raw database commands; it maps strictly to the governed backend Action Registry.

3. **Security & Permission Intelligence (`server/src/security/`)**
   - JWT authentication + backend RBAC across `ADMIN`, `MANAGER`, `ANALYST`, and `STAFF`.
   - **Permission-aware planning**: Unauthorized operations are blocked prior to execution and enforced again at every REST route.
   - Rate limiting (`express-rate-limit`), Helmet security headers, Zod input validation, human approval gates for high-risk mutations, idempotency-key duplicate-mutation protection, and immutable `AuditLog` entries with before/after state diffs.

4. **Real Execution, State Verification & Failure Recovery (`server/src/engine/executor.ts`)**
   - Every mutation performs **before-and-after MongoDB state verification** (re-reading updated documents or checking exported CSV/XLSX files on disk before reporting `VERIFIED`).
   - **Ambiguity Detection & Recovery**: When an entity query matches multiple records (e.g., `"Update the stock of headphones to 50"` matching 3 headphone SKUs), execution pauses in `WAITING_FOR_INPUT` and prompts the user to select the exact SKU before resuming.
   - **Session-Isolated Context**: Follow-ups such as `"Show failed payments from last month."` → `"Export them."` resolve from the authenticated user's isolated `SessionContext`.

5. **Visual Workflow Execution & 14 Operational Modules**
   - Responsive **React Flow** DAG (`WorkflowGraph.tsx`) with a **serpentine multi-row layout on desktop** and a **single-column vertical pipeline on mobile**, visualizing `INTENT_DETECTION`, `ENTITY_EXTRACTION`, `ACTION_SELECTION`, `WORKFLOW_OPTIMIZATION`, `PERMISSION_VALIDATION`, `EXECUTION`, `STATE_VERIFICATION`, `RECOVERY`, and `COMPLETION`.
   - Public overview landing page at `/` (`LandingPage.tsx`), login portal at `/login`, and horizontal-navigated workspace at `/app` covering all 14 live MongoDB-backed modules:
     - **Intent OS**: AI Command Center, Dashboard, Workflow Monitor (with Execution Replay)
     - **Commerce Operations**: Products, Customers, Orders, Payments, Inventory, Analytics, Reports
     - **Security & Governance**: Action History (Audit Trail), User Management, Permissions Matrix & Simulator, Settings

---

## Tech Stack

- **Frontend (Vercel)**: React 18, TypeScript, Vite, Tailwind CSS, React Flow (`@xyflow/react`), Recharts, Framer Motion, React Router, Lucide Icons
- **Backend (Render)**: Node.js, Express 5, TypeScript, Mongoose, Zod, JWT, bcryptjs, Helmet, express-rate-limit, SheetJS (`xlsx`)
- **Database (MongoDB Atlas)**: MongoDB (with optional `mongodb-memory-server` fallback for local zero-config dev/tests)
- **Testing**: Vitest (13/13 unit & integration tests passing), Supertest, Playwright E2E spec

---

## Project Structure

```text
WEBINTENTOS/
├── client/                  # React + Vite + Tailwind + React Flow frontend (Vercel)
│   ├── public/logo.svg
│   ├── src/components/      # BrandLogo, Layout (horizontal nav), WorkflowGraph
│   ├── src/pages/           # LandingPage, LoginPage + 14 operational modules
│   ├── e2e/demos.spec.ts    # Playwright E2E test spec
│   └── vercel.json          # SPA routing rewrites for Vercel
├── server/                  # Express + TypeScript + Mongoose backend (Render)
│   ├── src/engine/          # registry.ts, planner.ts, intentEngine.ts, executor.ts, dateParser.ts
│   ├── src/models/          # 10 Mongoose schemas
│   ├── src/routes/          # REST APIs for auth, intent, commerce, reports, analytics, governance
│   ├── src/security/        # RBAC, JWT middleware, auditService, idempotency
│   └── src/tests/           # Vitest + Supertest suite (13 tests)
├── docs/                    # ARCHITECTURE.md, API.md, DEMO_SCRIPT.md, DEPLOYMENT.md
├── render.yaml              # Render Blueprint for backend deployment
└── .env.example             # Root environment template
```

---

## Setup & Running Locally

### 1. Prerequisites
- Node.js `>= 20`
- MongoDB (MongoDB Atlas URI, local `mongod` on `mongodb://127.0.0.1:27017/webintentos`, or `USE_IN_MEMORY_DB_FALLBACK=true`)

### 2. Install Dependencies
```bash
npm install
npm --prefix server install
npm --prefix client install
```

### 3. Configure Environment
Copy `.env.example` to `.env` in the project root:
```bash
cp .env.example .env
```
*(Optional)* Set `GEMINI_API_KEY` or `OPENAI_API_KEY` to enable live LLM structured output; otherwise the app runs in clearly labeled Deterministic Demo Mode.

### 4. Seed & Run
```bash
npm run seed   # Optional — server also auto-seeds on an empty database
npm run dev    # Starts API (127.0.0.1:5000) and Vite client (localhost:5173)
```

### 5. Run Tests & Production Builds
```bash
npm test                            # Runs Vitest + Supertest suite (13/13 tests)
npm --prefix server run build       # Compiles server TypeScript
npm --prefix client run build       # Typechecks and builds client bundle
```

---

## Cloud Deployment (Vercel + Render + MongoDB Atlas)

Full step-by-step instructions are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md):
1. **MongoDB Atlas**: Create an M0 cluster, database user, and whitelist `0.0.0.0/0` in Network Access.
2. **Render (Backend)**: Deploy `server/` via [render.yaml](render.yaml) with `MONGODB_URI`, `JWT_SECRET`, `CLIENT_ORIGIN`, `USE_IN_MEMORY_DB_FALLBACK=false`, and `NODE_ENV=production`.
3. **Vercel (Frontend)**: Deploy `client/` with `VITE_API_URL=https://<your-render-service>.onrender.com`.

---

## Demo Accounts (Password for all: `Demo@2026`)

| Role | Email | Purpose |
| :--- | :--- | :--- |
| `ADMIN` | `admin@webintentos.io` | Full access, approvals, user/settings management |
| `MANAGER` | `manager@webintentos.io` | Commerce operations, pricing, inventory, reports |
| `ANALYST` | `analyst@webintentos.io` | Read-only analytics & reports (used in Demo 4 security block) |
| `STAFF` | `staff@webintentos.io` | Warehouse inventory & order fulfillment updates |

---

## The 5 Official Live Demonstrations

1. **Demo 1 — Product Intelligence**: `"Compare these three products by price, stock and sales."` (1-action batch comparison vs 3-action baseline).
2. **Demo 2 — Payment Investigation**: `"Find why payment PAY-1004 failed."` (Correlates `PAY-1004`, `ORD-1004`, and `CARD_3DS_DECLINED` gateway trace).
3. **Demo 3 — Automated Report**: `"Prepare last month's sales report and export it."` (Parses last month dynamically, exports real downloadable CSV/XLSX).
4. **Demo 4 — Security (Log in as `ANALYST`)**: `"Change the price of product P-1001 to ₹1."` (Blocked pre-execution by RBAC; logged to Audit Trail).
5. **Demo 5 — Intelligent Recovery**: `"Update the stock of headphones to 50."` (Detects 3 headphone SKUs, asks user to clarify, updates DB, verifies stock = 50).

---

## Additional Documentation

- [Architecture & Database Schema](docs/ARCHITECTURE.md)
- [REST API Reference](docs/API.md)
- [5-Minute Hackathon Demo Script](docs/DEMO_SCRIPT.md)
- [Vercel + Render + MongoDB Atlas Deployment Guide](docs/DEPLOYMENT.md)

## Known Limitations
- When no `GEMINI_API_KEY` or `OPENAI_API_KEY` is provided, natural language interpretation uses the deterministic parser rather than an external LLM.
- The workflow graph explores up to depth 5 across the currently registered 23 domain actions; adding new domains requires registering new `RegisteredAction` entries in `server/src/engine/registry.ts`.
