# NEXUS OPS – Multi-Agent Operations Control Tower

This project preserves the existing React/Vite NEXUS OPS interface and connects it to a Python business-workflow backend backed by SQLite.

## Requirements
- Node.js 20+ (npm included)
- Python 3.10+

## Run on Windows (PowerShell)
1. Extract the ZIP and open the extracted folder in VS Code.
2. Open a terminal in the project root.
3. Install frontend/server dependencies: `npm install`
4. Verify Python is available: `python --version`
5. Start the application: `npm run dev`
6. Open the local URL printed in the terminal (normally `http://localhost:3000`).

On macOS/Linux, the Python bridge uses `python3` by default. On Windows it uses `python`. Set the `PYTHON` environment variable if your Python executable has a different command/path.

## Workflow backend
The Express server forwards `/api/*` requests to the Python bridge. The bridge invokes the Python orchestrator, which runs the Inventory, Procurement, Finance, Transport and Operations modules and persists workflow state in `ops_control_tower/data.db`. Manager decisions are recorded in SQLite. The React dashboard polls `/api/state` for live state refreshes.

Order creation requires product, quantity, delivery deadline and delivery place. Existing databases are migrated automatically to add the delivery-place field. The seeded demo data includes the five configured industrial products and sample materials, inventory, vendors, quotations, vehicles and invoices.

## Backend tests
From `ops_control_tower/` run:

```bash
python -m pytest -q -p no:cacheprovider
```

The included automated tests cover input validation, the PUMP-100 50-unit approval/delay/re-source scenario, vendor modification, rejection, duplicate approval prevention, delivery-place persistence and impossible-deadline logging.

## Important demo behavior
This is a deterministic operational simulation using seeded supplier quotes, inventory, transport assumptions and dates. Shipment arrival, production advancement and dispatch actions are operator-triggered workflow transitions in the existing dashboard; they are not connected to live carrier tracking, real suppliers, banking/payment rails or physical factory systems. Gemini is optional and is used only for explanatory summaries; deterministic Python rules make operational and financial decisions.
