import re
import uuid
from typing import Any

from flask import Blueprint, g, jsonify, request
from pymongo import DESCENDING
from pymongo.errors import DuplicateKeyError

from backend.auth import require_admin, require_auth
from backend.db import get_conn
from backend.monitoring import (
    build_activity_query,
    format_duration,
    get_admin_overview_stats,
    log_employee_activity,
    sync_sqlite_to_mongo,
)
from backend.mongo_db import (
    DEPARTMENTS,
    ROLE_LEVELS,
    format_date_time,
    get_mongo_db,
    hash_password,
    serialize_doc,
    to_object_id,
)
from backend.orchestrator import ValidationError, decide_approval
from backend.routes_auth import _infer_department_role, create_user_account

admin_bp = Blueprint("admin_bp", __name__)

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


# ---------------------------------------------------------------------------
# ADMIN OVERVIEW & EMPLOYEE MANAGEMENT
# ---------------------------------------------------------------------------


@admin_bp.route("/api/admin/stats", methods=["GET"])
@require_admin
def api_admin_stats():
    conn = get_conn()
    try:
        sync_sqlite_to_mongo(conn)
    finally:
        conn.close()
    return jsonify({"ok": True, "stats": get_admin_overview_stats()})


@admin_bp.route("/api/admin/users", methods=["GET"])
@require_admin
def api_admin_list_users():
    db = get_mongo_db()
    query: dict[str, Any] = {}

    dept = request.args.get("department", "").strip()
    if dept and dept.upper() != "ALL":
        query["department"] = dept

    role = request.args.get("role", "").strip().lower()
    if role and role != "all":
        query["role"] = role

    status = request.args.get("status", "").strip().lower()
    if status and status != "all":
        query["status"] = status

    search = request.args.get("search", "").strip()
    if search:
        query["$or"] = [
            {"username": {"$regex": search, "$options": "i"}},
            {"name": {"$regex": search, "$options": "i"}},
            {"email": {"$regex": search, "$options": "i"}},
            {"employee_code": {"$regex": search, "$options": "i"}},
            {"department_role": {"$regex": search, "$options": "i"}},
        ]

    users = [
        serialize_doc(u)
        for u in db.users.find(query).sort([("role", 1), ("created_at", DESCENDING)])
    ]
    return jsonify({"ok": True, "users": users})


@admin_bp.route("/api/admin/users", methods=["POST"])
@require_admin
def api_admin_create_user():
    body = request.get_json(silent=True) or {}
    payload, code = create_user_account(body, created_by=g.current_user)
    return jsonify(payload), code


@admin_bp.route("/api/admin/users/<user_id>", methods=["GET"])
@require_admin
def api_admin_get_user(user_id: str):
    oid = to_object_id(user_id)
    if not oid:
        return jsonify({"ok": False, "error": "Invalid user ID."}), 400
    db = get_mongo_db()
    user = db.users.find_one({"_id": oid})
    if not user:
        return jsonify({"ok": False, "error": "Employee not found."}), 404

    recent_logins = []
    for item in db.login_history.find({"user_id": oid}).sort("login_at", DESCENDING).limit(15):
        s = serialize_doc(item) or {}
        s["duration_label"] = format_duration(s.get("session_duration_sec"))
        recent_logins.append(s)

    recent_activities = [
        serialize_doc(a)
        for a in db.activity_logs.find({"user_id": oid}).sort("timestamp", DESCENDING).limit(25)
    ]
    return jsonify(
        {
            "ok": True,
            "user": serialize_doc(user),
            "recent_logins": recent_logins,
            "recent_activities": recent_activities,
        }
    )


@admin_bp.route("/api/admin/users/<user_id>", methods=["PUT"])
@require_admin
def api_admin_update_user(user_id: str):
    oid = to_object_id(user_id)
    if not oid:
        return jsonify({"ok": False, "error": "Invalid user ID."}), 400
    db = get_mongo_db()
    existing = db.users.find_one({"_id": oid})
    if not existing:
        return jsonify({"ok": False, "error": "Employee not found."}), 404

    body = request.get_json(silent=True) or {}
    updates: dict[str, Any] = {}

    if "name" in body:
        name = str(body["name"]).strip()
        if not name:
            return jsonify({"ok": False, "error": "Employee name cannot be empty."}), 400
        updates["name"] = name

    if "username" in body:
        uname = str(body["username"]).strip().lower()
        if not uname or len(uname) < 3 or not re.match(r"^[a-z0-9_.-]+$", uname):
            return jsonify({"ok": False, "error": "Invalid username format."}), 400
        updates["username"] = uname

    if "email" in body:
        email = str(body["email"]).strip().lower()
        if not EMAIL_RE.match(email):
            return jsonify({"ok": False, "error": "Invalid email address."}), 400
        updates["email"] = email

    new_dept = str(body.get("department", existing["department"])).strip()
    if new_dept not in DEPARTMENTS:
        return (
            jsonify({"ok": False, "error": f"Invalid department. Choose from: {', '.join(DEPARTMENTS)}."}),
            400,
        )
    updates["department"] = new_dept

    new_role = str(body.get("role", existing["role"])).strip().lower()
    if new_role not in ROLE_LEVELS:
        return (
            jsonify({"ok": False, "error": f"Invalid role. Choose from: {', '.join(ROLE_LEVELS)}."}),
            400,
        )
    if str(existing["_id"]) == str(g.current_user["_id"]) and new_role != "admin":
        return jsonify({"ok": False, "error": "Cannot demote your own active Admin account."}), 400
    updates["role"] = new_role

    if "department_role" in body or "department" in body or "role" in body:
        updates["department_role"] = _infer_department_role(
            new_role, new_dept, str(body.get("department_role", ""))
        )

    ts_str, _, _ = format_date_time()
    updates["updated_at"] = ts_str

    try:
        db.users.update_one({"_id": oid}, {"$set": updates})
    except DuplicateKeyError:
        return jsonify({"ok": False, "error": "Username or email already exists."}), 409

    updated = db.users.find_one({"_id": oid})
    log_employee_activity(
        g.current_user,
        action_performed="USER_UPDATED",
        description=f"Updated account '{updated['username']}' ({updated['department']} / {updated['role']}).",
        activity_type="user_management",
        related_record_id=str(oid),
        action_status="completed",
        department_override="Executive",
    )
    return jsonify({"ok": True, "user": serialize_doc(updated)})


@admin_bp.route("/api/admin/users/<user_id>/status", methods=["PATCH"])
@require_admin
def api_admin_toggle_user_status(user_id: str):
    oid = to_object_id(user_id)
    if not oid:
        return jsonify({"ok": False, "error": "Invalid user ID."}), 400
    db = get_mongo_db()
    target = db.users.find_one({"_id": oid})
    if not target:
        return jsonify({"ok": False, "error": "Employee not found."}), 404

    body = request.get_json(silent=True) or {}
    new_status = str(body.get("status", "")).strip().lower()
    if new_status not in ("active", "inactive"):
        return jsonify({"ok": False, "error": "Status must be 'active' or 'inactive'."}), 400

    if str(target["_id"]) == str(g.current_user["_id"]) and new_status == "inactive":
        return jsonify({"ok": False, "error": "You cannot deactivate your own active Admin account."}), 400

    if target.get("role") == "admin" and new_status == "inactive":
        active_admins = db.users.count_documents({"role": "admin", "status": "active"})
        if active_admins <= 1:
            return jsonify({"ok": False, "error": "Cannot deactivate the last active Administrator."}), 400

    ts_str, _, _ = format_date_time()
    update_fields: dict[str, Any] = {"status": new_status, "updated_at": ts_str}
    if new_status == "inactive":
        update_fields["is_online"] = False
        db.login_history.update_many(
            {"user_id": oid, "login_status": "Online"},
            {"$set": {"login_status": "Offline", "logout_at": ts_str}},
        )

    db.users.update_one({"_id": oid}, {"$set": update_fields})
    updated = db.users.find_one({"_id": oid})

    log_employee_activity(
        g.current_user,
        action_performed=f"USER_{new_status.upper()}",
        description=f"Marked employee '{target['username']}' as {new_status}.",
        activity_type="user_management",
        related_record_id=str(oid),
        action_status="completed",
        department_override="Executive",
    )
    return jsonify({"ok": True, "user": serialize_doc(updated)})


@admin_bp.route("/api/admin/users/<user_id>/reset-password", methods=["POST"])
@require_admin
def api_admin_reset_password(user_id: str):
    oid = to_object_id(user_id)
    if not oid:
        return jsonify({"ok": False, "error": "Invalid user ID."}), 400
    db = get_mongo_db()
    target = db.users.find_one({"_id": oid})
    if not target:
        return jsonify({"ok": False, "error": "Employee not found."}), 404

    body = request.get_json(silent=True) or {}
    new_password = str(body.get("password", ""))
    if len(new_password) < 6:
        return jsonify({"ok": False, "error": "New password must be at least 6 characters."}), 400

    ts_str, _, _ = format_date_time()
    db.users.update_one(
        {"_id": oid},
        {"$set": {"password_hash": hash_password(new_password), "updated_at": ts_str}},
    )
    log_employee_activity(
        g.current_user,
        action_performed="PASSWORD_RESET",
        description=f"Admin securely reset password for '{target['username']}'.",
        activity_type="security",
        related_record_id=str(oid),
        action_status="completed",
        department_override="Executive",
    )
    return jsonify({"ok": True, "message": f"Password reset successfully for {target['username']}."})


@admin_bp.route("/api/admin/users/<user_id>", methods=["DELETE"])
@require_admin
def api_admin_delete_user(user_id: str):
    oid = to_object_id(user_id)
    if not oid:
        return jsonify({"ok": False, "error": "Invalid user ID."}), 400
    db = get_mongo_db()
    target = db.users.find_one({"_id": oid})
    if not target:
        return jsonify({"ok": False, "error": "Employee not found."}), 404

    if str(target["_id"]) == str(g.current_user["_id"]):
        return jsonify({"ok": False, "error": "Safeguard blocked: cannot delete your own Admin account."}), 400

    if target.get("role") == "admin":
        total_admins = db.users.count_documents({"role": "admin"})
        if total_admins <= 1:
            return jsonify({"ok": False, "error": "Safeguard blocked: cannot delete the last Administrator."}), 400

    db.users.delete_one({"_id": oid})
    log_employee_activity(
        g.current_user,
        action_performed="USER_DELETED",
        description=f"Deleted employee account '{target['username']}' ({target['email']}).",
        activity_type="user_management",
        related_record_id=str(oid),
        action_status="completed",
        department_override="Executive",
    )
    return jsonify({"ok": True, "message": f"Employee '{target['username']}' deleted."})


# ---------------------------------------------------------------------------
# ADMIN LOGIN HISTORY, ACTIVITY MONITORING, AGENT MONITORING
# ---------------------------------------------------------------------------


@admin_bp.route("/api/admin/login-history", methods=["GET"])
@require_admin
def api_admin_login_history():
    db = get_mongo_db()
    query: dict[str, Any] = {}

    username = request.args.get("username", "").strip()
    if username:
        query["username"] = {"$regex": username, "$options": "i"}

    dept = request.args.get("department", "").strip()
    if dept and dept.upper() != "ALL":
        query["department"] = dept

    status = request.args.get("login_status", "").strip()
    if status and status.upper() != "ALL":
        query["login_status"] = status

    limit = min(200, max(1, int(request.args.get("limit", "100"))))
    rows = []
    for item in db.login_history.find(query).sort("login_at", DESCENDING).limit(limit):
        d = serialize_doc(item) or {}
        d["duration_label"] = format_duration(d.get("session_duration_sec"))
        rows.append(d)
    return jsonify({"ok": True, "login_history": rows})


@admin_bp.route("/api/admin/activities", methods=["GET"])
@require_admin
def api_admin_activities():
    db = get_mongo_db()
    query = build_activity_query(request.args)
    limit = min(300, max(1, int(request.args.get("limit", "150"))))
    rows = [
        serialize_doc(a)
        for a in db.activity_logs.find(query).sort("timestamp", DESCENDING).limit(limit)
    ]
    return jsonify({"ok": True, "activities": rows})


@admin_bp.route("/api/admin/agent-activities", methods=["GET"])
@require_admin
def api_admin_agent_activities():
    conn = get_conn()
    try:
        sync_sqlite_to_mongo(conn)
    finally:
        conn.close()

    db = get_mongo_db()
    query: dict[str, Any] = {}
    dept = request.args.get("department", "").strip()
    if dept and dept.upper() != "ALL":
        query["department"] = dept
    decision = request.args.get("human_decision", "").strip().lower()
    if decision and decision != "all":
        query["human_decision"] = decision
    exec_status = request.args.get("execution_status", "").strip().lower()
    if exec_status and exec_status != "all":
        query["execution_status"] = exec_status

    rows = [
        serialize_doc(a)
        for a in db.agent_activities.find(query).sort("timestamp", DESCENDING).limit(150)
    ]
    return jsonify({"ok": True, "agent_activities": rows})


@admin_bp.route("/api/admin/approvals", methods=["GET"])
@require_admin
def api_admin_approvals():
    conn = get_conn()
    try:
        sync_sqlite_to_mongo(conn)
    finally:
        conn.close()
    db = get_mongo_db()
    status = request.args.get("status", "").strip().lower()
    query: dict[str, Any] = {}
    if status and status != "all":
        query["status"] = status
    rows = [
        serialize_doc(a)
        for a in db.approvals.find(query).sort([("status", -1), ("created_at", DESCENDING)]).limit(150)
    ]
    return jsonify({"ok": True, "approvals": rows})


# ---------------------------------------------------------------------------
# GENERAL ACTIVITY LOG ENDPOINTS (RBAC + IMMUTABLE AUDIT GUARDRAILS)
# ---------------------------------------------------------------------------


@admin_bp.route("/api/activities", methods=["POST"])
@require_auth
def api_create_activity():
    body = request.get_json(silent=True) or {}
    action_performed = str(body.get("action_performed", "")).strip()
    description = str(body.get("description", "")).strip()
    activity_type = str(body.get("activity_type", "general")).strip() or "general"
    related_record_id = str(body.get("related_record_id", "")).strip()
    action_status = str(body.get("action_status", "completed")).strip() or "completed"

    if not action_performed or not description:
        return (
            jsonify({"ok": False, "error": "action_performed and description are required."}),
            400,
        )

    # Always bind activity to the JWT-authenticated backend user, never frontend user_id/role
    entry = log_employee_activity(
        g.current_user,
        action_performed=action_performed,
        description=description,
        activity_type=activity_type,
        related_record_id=related_record_id,
        action_status=action_status,
    )
    return jsonify({"ok": True, "activity": entry}), 201


@admin_bp.route("/api/activities", methods=["GET"])
@require_auth
def api_list_activities():
    db = get_mongo_db()
    user = g.current_user
    if user.get("role") == "admin":
        query = build_activity_query(request.args)
    else:
        # Prevent non-admin employees from querying another employee's logs
        requested_emp = request.args.get("employee", "").strip()
        if requested_emp and requested_emp not in (str(user["_id"]), user["username"], user.get("employee_code", "")):
            return (
                jsonify(
                    {
                        "ok": False,
                        "error": "Forbidden: Employees cannot view another employee's activity records.",
                    }
                ),
                403,
            )
        query = build_activity_query(request.args)
        query["user_id"] = user["_id"]

    rows = [
        serialize_doc(a)
        for a in db.activity_logs.find(query).sort("timestamp", DESCENDING).limit(150)
    ]
    return jsonify({"ok": True, "activities": rows})


@admin_bp.route("/api/activities/employee/<user_id>", methods=["GET"])
@require_auth
def api_get_activities_by_employee(user_id: str):
    oid = to_object_id(user_id)
    if not oid:
        return jsonify({"ok": False, "error": "Invalid employee ID."}), 400

    caller = g.current_user
    if caller.get("role") != "admin" and str(caller["_id"]) != str(oid):
        return (
            jsonify(
                {
                    "ok": False,
                    "error": "Forbidden: You can only view your own activity history.",
                }
            ),
            403,
        )

    db = get_mongo_db()
    rows = [
        serialize_doc(a)
        for a in db.activity_logs.find({"user_id": oid}).sort("timestamp", DESCENDING).limit(150)
    ]
    return jsonify({"ok": True, "activities": rows})


@admin_bp.route("/api/activities/<_activity_id>", methods=["PUT", "PATCH", "DELETE"])
@require_auth
def api_block_audit_tampering(_activity_id: str):
    return (
        jsonify(
            {
                "ok": False,
                "error": "Forbidden: Audit activity logs are immutable and cannot be modified or deleted.",
            }
        ),
        403,
    )


# ---------------------------------------------------------------------------
# APPROVAL ENDPOINTS (MONGODB + SQLITE SYNC)
# ---------------------------------------------------------------------------


def _find_mongo_approval(db: Any, approval_id: str) -> dict[str, Any] | None:
    oid = to_object_id(approval_id)
    if oid:
        found = db.approvals.find_one({"_id": oid})
        if found:
            return found
    found_sql = db.approvals.find_one({"sqlite_approval_id": approval_id})
    if found_sql:
        return found_sql
    return db.approvals.find_one({"entity_id": approval_id})


def _resolve_approval_action(approval_id: str, decision: str) -> tuple[dict[str, Any], int]:
    conn = get_conn()
    try:
        sync_sqlite_to_mongo(conn)
        db = get_mongo_db()
        ap = _find_mongo_approval(db, approval_id)
        if not ap:
            return ({"ok": False, "error": f"Approval '{approval_id}' not found."}, 404)

        caller = g.current_user

        if ap.get("status") != "pending":
            return (
                {
                    "ok": False,
                    "error": f"Approval already {ap.get('status')} by {ap.get('decided_by') or 'manager'}.",
                },
                400,
            )

        body = request.get_json(silent=True) or {}
        note = str(body.get("note", "")).strip()[:240]
        ts_str, _, _ = format_date_time()
        clean_decision = str(decision or "").strip().lower()
        new_status = "approved" if clean_decision == "approve" else "rejected"

        if ap.get("sqlite_approval_id"):
            try:
                decide_approval(
                    conn,
                    approval_id=ap["sqlite_approval_id"],
                    decision=clean_decision,
                    decided_by=f"{caller['name']} ({caller.get('department_role', caller['role'])})",
                    note=note,
                    alt_vendor_id=body.get("alt_vendor_id"),
                )
            except ValidationError as exc:
                return ({"ok": False, "error": str(exc)}, 400)
            sync_sqlite_to_mongo(conn, actor_user=caller)
        else:
            if clean_decision not in ("approve", "reject"):
                return ({"ok": False, "error": "Department approvals only support 'approve' or 'reject'."}, 400)
            db.approvals.update_one(
                {"_id": ap["_id"]},
                {
                    "$set": {
                        "status": new_status,
                        "decided_by_id": caller["_id"],
                        "decided_by": f"{caller['name']} ({caller.get('department_role', caller['role'])})",
                        "decision_note": note,
                        "decided_at": ts_str,
                    }
                },
            )

        updated = db.approvals.find_one({"_id": ap["_id"]})
        log_employee_activity(
            caller,
            action_performed=f"APPROVAL_{new_status.upper()}",
            description=f"{new_status.capitalize()} request '{ap['title']}' ({ap.get('entity_id')}). Note: {note or 'None'}",
            activity_type="approval",
            related_record_id=ap.get("sqlite_approval_id") or str(ap["_id"]),
            action_status="completed",
            department_override=ap.get("department"),
        )
        return ({"ok": True, "approval": serialize_doc(updated)}, 200)
    finally:
        conn.close()


@admin_bp.route("/api/approvals/pending", methods=["GET"])
@require_auth
def api_pending_approvals():
    conn = get_conn()
    try:
        sync_sqlite_to_mongo(conn)
    finally:
        conn.close()

    db = get_mongo_db()
    query: dict[str, Any] = {"status": "pending"}

    rows = [
        serialize_doc(a)
        for a in db.approvals.find(query).sort("created_at", DESCENDING).limit(100)
    ]
    return jsonify({"ok": True, "approvals": rows})


@admin_bp.route("/api/approvals/<approval_id>/approve", methods=["POST"])
@require_auth
def api_approve_request(approval_id: str):
    payload, code = _resolve_approval_action(approval_id, "approve")
    return jsonify(payload), code


@admin_bp.route("/api/approvals/<approval_id>/reject", methods=["POST"])
@require_auth
def api_reject_request(approval_id: str):
    payload, code = _resolve_approval_action(approval_id, "reject")
    return jsonify(payload), code


# ---------------------------------------------------------------------------
# DEPARTMENT WORKFLOW ACTIONS (TRACKED IN ACTIVITY LOG + MONGODB APPROVALS)
# ---------------------------------------------------------------------------


@admin_bp.route("/api/departments/mongo-approvals", methods=["GET"])
@require_auth
def api_department_mongo_approvals():
    conn = get_conn()
    try:
        sync_sqlite_to_mongo(conn)
    finally:
        conn.close()

    db = get_mongo_db()
    query: dict[str, Any] = {}

    rows = [
        serialize_doc(a)
        for a in db.approvals.find(query).sort([("status", -1), ("created_at", DESCENDING)]).limit(100)
    ]
    return jsonify({"ok": True, "approvals": rows})


@admin_bp.route("/api/departments/inventory/adjust", methods=["POST"])
@require_auth
def api_dept_inventory_adjust():
    body = request.get_json(silent=True) or {}
    material_code = str(body.get("material_code", "")).strip()
    try:
        delta_qty = int(body.get("delta_qty", 0))
    except (TypeError, ValueError):
        return jsonify({"ok": False, "error": "delta_qty must be a whole number."}), 400
    reason = str(body.get("reason", "Manual stock count adjustment")).strip()

    if not material_code or delta_qty == 0:
        return jsonify({"ok": False, "error": "material_code and non-zero delta_qty are required."}), 400

    conn = get_conn()
    try:
        mat = conn.execute("SELECT * FROM materials WHERE code = ?", (material_code,)).fetchone()
        if not mat:
            return jsonify({"ok": False, "error": f"Material '{material_code}' not found."}), 404
        new_on_hand = max(0, int(mat["on_hand"]) + delta_qty)
        with conn:
            conn.execute(
                "UPDATE materials SET on_hand = ? WHERE code = ?",
                (new_on_hand, material_code),
            )
    finally:
        conn.close()

    log_employee_activity(
        g.current_user,
        action_performed="INVENTORY_STOCK_ADJUSTED",
        description=f"Adjusted {material_code} ({mat['name']}) by {delta_qty:+d} {mat['unit']} -> {new_on_hand}. Reason: {reason}",
        activity_type="inventory",
        related_record_id=material_code,
        action_status="completed",
        department_override="Inventory",
    )
    return jsonify({"ok": True, "material_code": material_code, "on_hand": new_on_hand})


@admin_bp.route("/api/departments/procurement/request", methods=["POST"])
@require_auth
def api_dept_procurement_request():
    body = request.get_json(silent=True) or {}
    material_code = str(body.get("material_code", "")).strip()
    vendor_id = str(body.get("vendor_id", "")).strip()
    try:
        qty = int(body.get("qty", 0))
        amount = float(body.get("amount", 0))
    except (TypeError, ValueError):
        return jsonify({"ok": False, "error": "qty and amount must be valid numbers."}), 400
    note = str(body.get("note", "")).strip()

    if not material_code or not vendor_id or qty <= 0 or amount <= 0:
        return jsonify({"ok": False, "error": "material_code, vendor_id, positive qty and amount required."}), 400

    db = get_mongo_db()
    ts_str, _, _ = format_date_time()
    req_id = f"PRQ-{uuid.uuid4().hex[:6].upper()}"
    doc = {
        "entity_type": "purchase_order",
        "entity_id": req_id,
        "order_id": "",
        "title": f"Procurement Request: {qty} × {material_code} via {vendor_id}",
        "summary": note or f"Requested by {g.current_user['name']} for replenishment.",
        "amount": round(amount, 2),
        "risk_level": "high" if amount >= 100000 else "medium",
        "department": "Procurement",
        "status": "pending",
        "requested_by_id": g.current_user["_id"],
        "requested_by_username": g.current_user["username"],
        "decided_by_id": None,
        "decided_by": "",
        "decision_note": "",
        "created_at": ts_str,
        "decided_at": "",
    }
    res = db.approvals.insert_one(doc)
    doc["_id"] = res.inserted_id

    log_employee_activity(
        g.current_user,
        action_performed="PROCUREMENT_REQUEST_CREATED",
        description=f"Submitted procurement request {req_id} for {qty} × {material_code} (₹{amount:,.0f}) from {vendor_id}.",
        activity_type="procurement",
        related_record_id=req_id,
        action_status="pending",
        department_override="Procurement",
    )
    return jsonify({"ok": True, "approval": serialize_doc(doc)}), 201


@admin_bp.route("/api/departments/finance/payment-request", methods=["POST"])
@require_auth
def api_dept_finance_payment_request():
    body = request.get_json(silent=True) or {}
    vendor_name = str(body.get("vendor_name", "")).strip()
    invoice_no = str(body.get("invoice_no", "")).strip()
    try:
        amount = float(body.get("amount", 0))
    except (TypeError, ValueError):
        return jsonify({"ok": False, "error": "amount must be numeric."}), 400
    note = str(body.get("note", "")).strip()

    if not vendor_name or not invoice_no or amount <= 0:
        return jsonify({"ok": False, "error": "vendor_name, invoice_no, and positive amount are required."}), 400

    db = get_mongo_db()
    ts_str, _, _ = format_date_time()
    pay_id = f"PAY-{uuid.uuid4().hex[:6].upper()}"
    doc = {
        "entity_type": "payment_request",
        "entity_id": pay_id,
        "order_id": "",
        "title": f"Finance Payment Release: {invoice_no} ({vendor_name})",
        "summary": note or f"Payment release requested by {g.current_user['name']}.",
        "amount": round(amount, 2),
        "risk_level": "high" if amount >= 100000 else "medium",
        "department": "Finance",
        "status": "pending",
        "requested_by_id": g.current_user["_id"],
        "requested_by_username": g.current_user["username"],
        "decided_by_id": None,
        "decided_by": "",
        "decision_note": "",
        "created_at": ts_str,
        "decided_at": "",
    }
    res = db.approvals.insert_one(doc)
    doc["_id"] = res.inserted_id

    log_employee_activity(
        g.current_user,
        action_performed="FINANCE_PAYMENT_REQUESTED",
        description=f"Requested payment approval {pay_id} for {invoice_no} ({vendor_name}, ₹{amount:,.0f}).",
        activity_type="finance",
        related_record_id=pay_id,
        action_status="pending",
        department_override="Finance",
    )
    return jsonify({"ok": True, "approval": serialize_doc(doc)}), 201


@admin_bp.route("/api/departments/operations/tasks", methods=["GET"])
@require_auth
def api_dept_list_ops_tasks():
    db = get_mongo_db()
    tasks = [
        serialize_doc(t)
        for t in db.department_tasks.find({"department": "Operations"}).sort("created_at", DESCENDING).limit(100)
    ]
    return jsonify({"ok": True, "tasks": tasks})


@admin_bp.route("/api/departments/operations/tasks", methods=["POST"])
@require_auth
def api_dept_create_ops_task():
    body = request.get_json(silent=True) or {}
    title = str(body.get("title", "")).strip()
    description = str(body.get("description", "")).strip()
    priority = str(body.get("priority", "medium")).strip().lower()
    related_record_id = str(body.get("related_record_id", "")).strip()

    if not title:
        return jsonify({"ok": False, "error": "Task title is required."}), 400
    if priority not in ("low", "medium", "high"):
        priority = "medium"

    db = get_mongo_db()
    ts_str, date_str, time_str = format_date_time()
    task_code = f"TSK-{uuid.uuid4().hex[:4].upper()}"
    doc = {
        "task_code": task_code,
        "title": title,
        "description": description,
        "department": "Operations",
        "priority": priority,
        "status": "pending",
        "assigned_to": g.current_user["username"],
        "created_by_id": g.current_user["_id"],
        "created_by_username": g.current_user["username"],
        "related_record_id": related_record_id,
        "date": date_str,
        "time": time_str,
        "created_at": ts_str,
        "updated_at": ts_str,
    }
    res = db.department_tasks.insert_one(doc)
    doc["_id"] = res.inserted_id

    log_employee_activity(
        g.current_user,
        action_performed="TASK_CREATED",
        description=f"Created task {task_code}: {title}",
        activity_type="task",
        related_record_id=task_code,
        action_status="completed",
        department_override="Operations",
    )
    return jsonify({"ok": True, "task": serialize_doc(doc)}), 201


@admin_bp.route("/api/departments/operations/tasks/<task_id>", methods=["PATCH"])
@require_auth
def api_dept_update_ops_task(task_id: str):
    oid = to_object_id(task_id)
    if not oid:
        return jsonify({"ok": False, "error": "Invalid task ID."}), 400

    db = get_mongo_db()
    task = db.department_tasks.find_one({"_id": oid})
    if not task:
        return jsonify({"ok": False, "error": "Task not found."}), 404

    body = request.get_json(silent=True) or {}
    new_status = str(body.get("status", "")).strip().lower()
    if new_status not in ("pending", "in_progress", "completed"):
        return jsonify({"ok": False, "error": "Status must be pending, in_progress, or completed."}), 400

    ts_str, _, _ = format_date_time()
    db.department_tasks.update_one(
        {"_id": oid}, {"$set": {"status": new_status, "updated_at": ts_str}}
    )
    updated = db.department_tasks.find_one({"_id": oid})

    action_name = "TASK_COMPLETED" if new_status == "completed" else "TASK_UPDATED"
    log_employee_activity(
        g.current_user,
        action_performed=action_name,
        description=f"Updated task {task.get('task_code', task_id)} ('{task['title']}') -> {new_status}",
        activity_type="task",
        related_record_id=task.get("task_code", str(oid)),
        action_status="completed",
        department_override="Operations",
    )
    return jsonify({"ok": True, "task": serialize_doc(updated)})
