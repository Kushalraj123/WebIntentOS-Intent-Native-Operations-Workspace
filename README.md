# WebIntentOS — Intent-Based Web Navigation

> **"Stop navigating websites. Start achieving goals."**
> SpectoV National Hackathon 2026 • Problem Statement: `SNH-WD-05` (Web Development Track)

WebIntentOS is an intent-native operations workspace where users express business objectives in natural language and a deterministic **Shortest-Valid-Workflow Engine** compiles, permission-validates, executes, verifies, and audits the lowest-cost valid workflow on real MongoDB state — side-by-side with a full 14-module traditional SaaS operations interface.

---

## Key Capabilities & Competitive Differentiators

1. **Deterministic Shortest-Valid-Workflow Engine (`server/src/engine/planner.ts`)**
   - Models an extensible **Action Registry** (`server/src/engine/registry.ts`) where every action declares Zod input schemas, capability `preconditions`, semantic `produces`, explicit `dependencies`, RBAC `requiredPermissions`, `riskLevel`, `estimatedTimeMs`, `resourceWeight`, `execute()`, and `verify()`.
   - Explores the state-capability graph to enumerate valid workflows and selects the minimum-cost valid workflow using a configurable cost function (`actionCount`, `executionTime`, `risk`, `resourceUsage`).
   - Displays a **Shortest Workflow Proof** comparing the selected workflow against a measured unoptimized valid baseline, listing excluded redundant steps and formal step-by-step precondition validity.

2. **AI Intent Engine (`server/src/engine/intentEngine.ts`)**
   - Extracts `goal`, `entities`, `conditions`, `dateRange`, `requiredData`, `outputFormat`, `missingInformation`, `potentialRisks`, and `confidence` into Zod-validated JSON.
   - Supports **Gemini / OpenAI structured JSON output** when API keys are set, and transparently falls back to an honest, clearly labeled **Deterministic Demo Mode** when offline or unconfigured.
   - AI never runs raw database commands; it maps strictly to the governed backend Action Registry.

3. **Security & Permission Intelligence (`server/src/security/`)**
   - JWT authentication + backend RBAC across `ADMIN`, `MANAGER`, `ANALYST`, and `STAFF`.
   - **Permission-aware planning**: Unauthorized actions are blocked before execution and enforced again on REST routes.
   - Rate limiting, Helmet security headers, Zod input validation, human approval gates for high-risk mutations, idempotency key duplicate-mutation protection, and immutable `AuditLog` entries.

4. **Real Execution, State Verification & Failure Recovery (`server/src/engine/executor.ts`)**
   - Every mutation performs **before-and-after MongoDB state verification** (re-reading updated documents or checking exported files on disk before reporting `VERIFIED`).
   - **Ambiguity Detection & Recovery**: When an entity query matches multiple records (e.g., `"Update the stock of headphones to 50"` matching 3 headphone SKUs), execution pauses in `WAITING_FOR_INPUT` and prompts the user to select the exact SKU before resuming.
   - **Session-Isolated Context**: Follow-ups such as `"Show failed payments from last month."` → `"Export them."` resolve from the authenticated user's isolated `SessionContext`.

5. **Visual Workflow Execution & 14 Operational Modules**
   - Interactive **React Flow** DAG visualizing `INTENT_DETECTION`, `ENTITY_EXTRACTION`, `ACTION_SELECTION`, `WORKFLOW_OPTIMIZATION`, `PERMISSION_VALIDATION`, `EXECUTION`, `STATE_VERIFICATION`, `RECOVERY`, and `COMPLETION`.
   - All 14 modules operate on the same MongoDB database: AI Command Center, Dashboard, Products, Customers, Orders, Payments, Inventory, Analytics, Reports, Workflow Monitor (with Execution Replay), Action History, User Management, Permissions Matrix & Simulator, and Settings.

---

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Flow (`@xyflow/react`), Recharts, Framer Motion, React Router, Lucide Icons
- **Backend**: Node.js, Express 5, TypeScript, Mongoose, Zod, JWT, bcryptjs, Helmet, express-rate-limit, SheetJS (`xlsx`)
- **Database**: MongoDB (connects to `MONGODB_URI`, with optional `mongodb-memory-server` fallback when `USE_IN_MEMORY_DB_FALLBACK=true`)
- **Testing**: Vitest, Supertest, Playwright

---

## Setup & Running Locally

### 1. Prerequisites
- Node.js `>= 20`
- MongoDB (local `mongod` on `mongodb://127.0.0.1:27017/webintentos`, or keep `USE_IN_MEMORY_DB_FALLBACK=true` for zero-setup demo mode)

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

### 4. Seed the Database (Optional — server also auto-seeds on empty DB)
```bash
npm run seed
```

### 5. Start Development Servers
```bash
npm run dev
```
- **Frontend**: `http://localhost:5173`
- **Backend API**: `http://127.0.0.1:5000`

### 6. Run Tests
```bash
npm test
```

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

## Known Limitations
- When no `GEMINI_API_KEY` or `OPENAI_API_KEY` is provided, natural language interpretation uses the deterministic parser rather than an external LLM.
- The workflow graph explores up to depth 5 across the currently registered 15 domain actions; adding new domains requires registering new `RegisteredAction` entries in `server/src/engine/registry.ts`.
