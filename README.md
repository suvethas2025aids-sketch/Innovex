# NEXUS OPS — AI-Powered Enterprise Automation & Control Tower

NEXUS OPS unifies disconnected enterprise functions (**Inventory**, **Procurement**, **Transport**, **Finance**, and **Operations**) under an **Orchestrator Agent** with risk-tiered human-in-the-loop governance, predictive telemetry, and live cross-department auditability.

---

## Technology Stack

- **Backend & Multi-Agent Engine:** Python 3, Flask, Waitress WSGI (8 threads, production server)
- **Frontend UI:** React 19 + Vite + Tailwind CSS (100% pure JavaScript `.js` / `.jsx`)
- **Polyglot Persistence (Single Unified Telemetry Story):**
  - **SQLite (`ops_control_tower/data.db`, WAL mode):** ACID transactions for orders, Bills of Materials (BOM), stock reservations (`order_reservations`), vendor quotes, Purchase Orders, vendor-grouped shipments, material receipts, finished-goods dispatches, invoices, approvals, and `agent_log`.
  - **MongoDB (`nexus_ops_enterprise`):** Employee accounts (`bcrypt` password hashes), JWT RBAC & login lockout tracking (`login_attempts`), login/logout session history, immutable employee activity audit logs, Operations floor tasks, and automatically reconciled approval/agent-activity mirrors.
- **Generative AI & Offline Copilot:** Optional Google Gemini (`GEMINI_API_KEY`) for natural-language decision briefs & telemetry Q&A (`POST /api/ai/ask`), with built-in deterministic offline fallback so every feature runs cleanly without external API access.

---

## System Architecture

```text
+------------------------------------------------------------------------+
|  React 19 Pure JS Control Tower & Admin Console (src/*.jsx -> dist/)   |
|  Homepage | Auth | Control Tower (10 Consoles) | Admin Audit Console   |
+-----------------------------------+------------------------------------+
                                    | REST JSON + JWT Bearer Auth
                                    v
+------------------------------------------------------------------------+
|  Python Flask + Waitress WSGI (app.py -> ops_control_tower/backend/)   |
|  Auth/RBAC (routes_auth, routes_admin) | Orchestrator | Proactive Scan |
+----+-----------+-----------+-----------+-----------+-----------+-------+
     |           |           |           |           |           |
     v           v           v           v           v           v
[Inventory] [Procurement] [Transport] [Finance] [Operations] [Orchestrator]
 BOM & Res.  Urgency wts   Corridor    Z-score   Finite 2-    Propose-Critique-
 EWMA Burn   Split-Order   Milk-Run    Outliers  Line EDD     Resolve Debate &
 Rate + DoS  Scoring+MOQ   Fleet+ETA   >15%/>30d Queue & QA   Escalation Gate
     \           |           |           |           |           /
      +----------+-----------+-----------+-----------+----------+
                                    |
          +-------------------------+-------------------------+
          v                                                   v
+-----------------------------+               +-----------------------------+
| SQLite WAL (data.db)        |  reconciled   | MongoDB                     |
| Orders, BOM, Stock, POs,    | <===========> | Users (bcrypt), JWT/Sessions|
| Shipments, Invoices, Logs   |  mirror sync  | Activity Audit, Approvals   |
+-----------------------------+               +-----------------------------+
```

---

## Where & Why AI Is Used vs. Deterministic Logic

1. **Deterministic Rules & Accounting Guardrails (Zero Hallucinations):**
   - BOM explosion (`Required = qty_per_unit × order_qty`), unique SQLite stock reservation locks, MOQ enforcement, freight pricing formulas, duplicate invoice detection, `>15%` contract price variance, `>30 days` overdue checks, strict stage-gate transitions (production cannot begin until all shipments arrive; dispatch requires production completion), and policy escalation thresholds (`<= ₹50,000` low risk vs. medium/high human approval) execute strictly deterministically in Python.
2. **Predictive ML & Optimization Layer:**
   - **Inventory Agent (`inventory.py`):** Exponentially weighted moving demand & Days-of-Supply forecasting (`forecast_material_burn_rate`) flags upcoming stockouts before customer deadlines break.
   - **Finance Agent (`finance.py`):** Combines deterministic rules with statistical Z-score ratio anomaly scoring (`statistical_outliers`) across vendor invoice histories.
   - **Procurement Agent (`procurement.py`):** Shifts scoring weights dynamically based on `days_left` urgency (`_adaptive_weights`) and evaluates partial split-sourcing (`evaluate_split_sourcing`).
   - **Transport Agent (`transport.py`):** Plans multi-trip vehicle classes and identifies Southern/Western regional corridor consolidation (`plan_corridor_consolidation`) for freight ₹ and CO₂ kg reductions.
   - **Operations Agent (`ops.py`):** Models a finite 2-line manufacturing capacity queue ordered by Earliest Due Date (`compute_capacity_schedule`).
   - **Orchestrator Agent (`orchestrator.py`):** Runs a `Propose → Critique → Resolve` consensus across agents with a computed Confidence Score and triggers proactive background scans (`monitor_worker.py`) every 45 seconds.
3. **Generative AI Layer (`llm.py`):**
   - Synthesizes plain-English executive summaries, per-approval decision briefs (`generate_approval_decision_brief`), and grounded natural-language telemetry answers (`answer_ops_query` via `POST /api/ai/ask`) over live SQLite + MongoDB snapshots—automatically switching to deterministic offline generation if `GEMINI_API_KEY` is unset or unreachable.

---

## Sample Synthetic Data & Reproducibility

- **Synthetic Catalog & Data (`ops_control_tower/backend/seed.py`):**
  - 5 Industrial SKUs: `COMP-200` (Rotary Air Compressor), `CONV-400` (Automated Conveyor Module), `GEN-350` (Industrial Power Generator), `PUMP-100` (Industrial Water Pump), and `VALVE-50` (Hydraulic Control Valve).
  - 8 raw materials, 5 regional vendors (`24` vendor quotes), sample orders spanning lifecycle stages, inbound shipments, and 4 audit invoices (covering clean, `>15%` overcharged, `>30d` overdue, and duplicate scenarios).
- **Default Accounts (MongoDB, `bcrypt` hashed):**
  - Admin: `admin` / `Admin@123` (full Control Tower + Admin Enterprise Monitoring Console)
  - Department Managers / Employees: `inv_mgr`, `proc_mgr`, `trans_mgr`, `fin_mgr`, `ops_mgr`, `dev_emp` (`Nexus@123`) — every logged-in employee can collaborate across all 6 agents.

### Step-by-Step Setup & Reproducible Run (Windows / macOS / Linux)

1. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   npm install
   ```
2. **Build the pure JavaScript frontend bundle:**
   ```bash
   npm run build
   ```
3. **Ensure MongoDB is running** on `mongodb://127.0.0.1:27017/` (or set `MONGO_URI`).
4. **Seed & start the Waitress production server:**
   ```bash
   python ops_control_tower/backend/seed.py
   python app.py
   ```
   Open **http://localhost:5000** in your browser.
5. **Run the automated test suite & reproducible CLI walkthrough:**
   ```bash
   python -m pytest ops_control_tower/tests -v
   python scripts/reproduce_demo.py
   ```
   In the UI, Administrators can reset operational SQLite + mirrored MongoDB data anytime via **Reset Demo** (`POST /api/reset`).

---

## Limitations & Future Improvements

- **Current Prototype Limitations:** Single factory hub (Coimbatore), synthetic vendor quote table, fixed truck capacity classes (`500 kg` van to `5T` truck), simulated delay shocks, and single-node SQLite + MongoDB persistence.
- **Future Improvements:** Real-time ERP/WMS adapters (SAP/Odoo/Tally webhooks), carrier GPS/telematics ETA streams, multi-warehouse stock balancing & inter-plant transfers, external supplier EDI quotation feeds, and multi-region PostgreSQL + worker queue scaling.
