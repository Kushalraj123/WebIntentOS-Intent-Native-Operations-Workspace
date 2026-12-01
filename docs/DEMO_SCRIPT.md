# WebIntentOS 5-Minute Live Hackathon Demo Script

## Opening Hook (0:00 – 0:30): Traditional Navigation vs Intent-Native Execution
1. Show the **Products** and **Payments** modules briefly: point out that traditionally, answering a cross-module business question takes 5–8 clicks, filters, and manual exports.
2. Switch to the **AI Command Center** (`/`): *"Stop navigating websites. Start achieving goals."*

## Demo 1 — Product Intelligence & Shortest Workflow Proof (0:30 – 1:20)
- Sign in as **ADMIN** (`admin@webintentos.io`).
- Click **Demo 1 • Product Intelligence**: `"Compare these three products by price, stock and sales."`
- Highlight:
  - **Shortest-Valid-Workflow Proof**: Selected `1 action` (`product.compareDirect`) vs Unoptimized valid baseline (`3 actions`: `product.list → product.resolveTopIds → product.compareFromIds`) — **67% fewer actions**.
  - Live **React Flow** pipeline nodes turning `COMPLETED` and `VERIFIED`.
  - Verified comparison table and winner insights (`P-1003` top revenue, `P-1002` lowest price & highest stock).

## Demo 2 — Payment Investigation (1:20 – 2:00)
- Click **Demo 2 • Payment Investigation**: `"Find why payment PAY-1004 failed."`
- Highlight unified correlated diagnosis (`payment.investigate`) linking `PAY-1004`, `ORD-1004`, `CARD_3DS_DECLINED`, gateway trace `rzp_err_3ds_timeout_9914`, and actionable recovery advice.

## Demo 3 — Automated Report & Contextual Follow-Up (2:00 – 3:00)
- Click **Demo 3 • Automated Report**: `"Prepare last month's sales report and export it."`
- Click **Download CSV** to show a real generated file from disk.
- Run follow-up: `"Show failed payments from last month."` → then `"Export them."` to demonstrate session-isolated conversational context.

## Demo 4 — Security & RBAC Enforcement (3:00 – 3:45)
- Click **Switch Account**, sign in with one click as **ANALYST** (`analyst@webintentos.io`).
- Click **Demo 4 • Security Block (Analyst)**: `"Change the price of product P-1001 to ₹1."`
- Show the **RBAC Validation** node turning `BLOCKED` before execution, price remaining unchanged in MongoDB, and the blocked attempt recorded in **Action History**.

## Demo 5 — Intelligent Ambiguity Recovery & State Verification (3:45 – 4:45)
- Switch back to **ADMIN** (or **STAFF**).
- Click **Demo 5 • Intelligent Recovery**: `"Update the stock of headphones to 50."`
- Show the workflow pausing in `WAITING_FOR_INPUT` with all 3 headphone SKUs (`P-1005`, `P-1006`, `P-1007`).
- Select `P-1006 (SonicPulse AirMax ANC Headphones)`.
- Show the database update, **before-and-after verification** (re-read from MongoDB confirming `stock === 50`), and navigate to **Inventory** to prove the traditional UI reflects the live state change immediately!
