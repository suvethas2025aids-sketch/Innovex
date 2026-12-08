import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Bell, Bot, Boxes, CheckCircle2, ClipboardCheck, Factory, FileText, IndianRupee, LayoutDashboard, LogOut, MapPin, Menu, Package, Play, Plus, RefreshCw, RotateCcw, Search, ShieldAlert, ShieldCheck, ShoppingCart, SlidersHorizontal, Sparkles, Truck, X, XCircle, } from 'lucide-react';
import { NexusLogoMark } from './NexusIcons.jsx';
import { AgentOrbitHubSvg, CircularGauge, DonutRingChart, LiveOperationsMap, MiniSparkline, OperationsMultiLineChart, } from './ControlTowerCharts.jsx';
import { DeliveryMapPicker, } from './DeliveryMapPicker.jsx';
import { authFetch } from '../utils/api.js';
function getAllowedTabsForUser(_user) {
    return [
        'overview',
        'agents',
        'orders',
        'inventory',
        'procurement',
        'transport',
        'finance',
        'operations',
        'approvals',
        'reports',
    ];
}
const SEVEN_STAGES = [
    '1. Order Placed',
    '2. Materials Check',
    '3. Purchase Order',
    '4. Human Approval',
    '5. Material Transport',
    '6. Production & QA',
    '7. Dispatch & Delivery',
];
const SHIPMENT_STATUSES = [
    'Planned',
    'Dispatched',
    'In Transit',
    'Delayed',
    'Arrived',
    'Cancelled',
];
function formatINR(val) {
    return `₹${Math.round(val).toLocaleString('en-IN')}`;
}
function defaultFutureDate(daysAhead = 21) {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    return d.toISOString().slice(0, 10);
}
export default function ControlTowerView({ initialTab = 'overview', currentUser, onBackHome, onOpenAdminDashboard, onLogout, onAuthExpired, }) {
    const allowedTabs = getAllowedTabsForUser(currentUser);
    const resolvedInitialTab = allowedTabs.includes(initialTab) ? initialTab : allowedTabs[0];
    const [activeTab, setActiveTab] = useState(resolvedInitialTab);
    const [state, setState] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busyAction, setBusyAction] = useState(null);
    const [toasts, setToasts] = useState([]);
    const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
    // Header search & range
    const [globalSearch, setGlobalSearch] = useState('');
    const [chartRange, setChartRange] = useState('7D');
    const [inventorySearch, setInventorySearch] = useState('');
    // Order form state
    const [productId, setProductId] = useState('PUMP-100');
    const [qty, setQty] = useState('50');
    const [dueDate, setDueDate] = useState(defaultFutureDate(21));
    const [deliveryPlace, setDeliveryPlace] = useState('Chennai');
    const [selectedLocation, setSelectedLocation] = useState({
        name: 'Chennai',
        lat: 13.0827,
        lng: 80.2707,
        distance_km: 521.4,
        estimated_transit_days: 2,
    });
    const [customerName, setCustomerName] = useState('Apex Industrial Corp');
    const [orderError, setOrderError] = useState('');
    const submittingOrderRef = useRef(false);
    // Approvals state
    const [managerName, setManagerName] = useState(`${currentUser.name} (${currentUser.department_role || currentUser.role})`);
    const [approvalNotes, setApprovalNotes] = useState({});
    const [selectedAltVendor, setSelectedAltVendor] = useState({});
    const [mongoApprovals, setMongoApprovals] = useState([]);
    // Department interactive workflow states
    const [adjMaterial, setAdjMaterial] = useState('MAT-STEEL');
    const [adjDelta, setAdjDelta] = useState('25');
    const [adjReason, setAdjReason] = useState('Cycle count replenishment');
    const [procMat, setProcMat] = useState('MAT-STEEL');
    const [procVendor, setProcVendor] = useState('VND-C');
    const [procQty, setProcQty] = useState('40');
    const [procAmount, setProcAmount] = useState('17800');
    const [procNote, setProcNote] = useState('');
    const [finVendor, setFinVendor] = useState('Bharat Forge Metals');
    const [finInvoice, setFinInvoice] = useState('INV-2026-901');
    const [finAmount, setFinAmount] = useState('48500');
    const [finNote, setFinNote] = useState('');
    const [opsTasks, setOpsTasks] = useState([]);
    const [newTaskTitle, setNewTaskTitle] = useState('');
    const [newTaskDesc, setNewTaskDesc] = useState('');
    const [newTaskPriority, setNewTaskPriority] = useState('medium');
    // What-If Simulator state
    const [whatIfDelay, setWhatIfDelay] = useState(7);
    const [whatIfShortage, setWhatIfShortage] = useState(25);
    const [whatIfResult, setWhatIfResult] = useState(null);
    // Transport custom delay state
    const [customDelayDays, setCustomDelayDays] = useState({});
    // Agent log filter & agent redirect reason state
    const [agentFilter, setAgentFilter] = useState('ALL');
    const [focusedAgent, setFocusedAgent] = useState(null);
    const AGENT_TAB_MAP = {
        'Inventory Agent': 'inventory',
        'Procurement Agent': 'procurement',
        'Transport Agent': 'transport',
        'Finance Agent': 'finance',
        'Operations Agent': 'operations',
        'Orchestrator Agent': 'approvals',
    };
    const redirectToAgent = useCallback((tab, agentName, preferredLog = null) => {
        const resolvedTab = tab || AGENT_TAB_MAP[agentName] || 'agents';
        setFocusedAgent({ agentName, tab: resolvedTab, log: preferredLog });
        setActiveTab(resolvedTab);
        setMobileSidebarOpen(false);
    }, []);
    const pushToast = useCallback((message, tone = 'info') => {
        const id = Date.now() + Math.floor(Math.random() * 1000);
        setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
        window.setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 5200);
    }, []);
    const fetchState = useCallback(async () => {
        try {
            const res = await authFetch('/api/state');
            if (res.status === 401) {
                onAuthExpired();
                return;
            }
            if (!res.ok)
                throw new Error('Failed to load Control Tower state');
            const data = (await res.json());
            setState(data);
            // Load MongoDB department approvals & Operations tasks when authorized
            const apRes = await authFetch('/api/departments/mongo-approvals');
            if (apRes.ok) {
                const apData = (await apRes.json());
                if (apData.ok && apData.approvals)
                    setMongoApprovals(apData.approvals);
            }
            const taskRes = await authFetch('/api/departments/operations/tasks');
            if (taskRes.ok) {
                const taskData = (await taskRes.json());
                if (taskData.ok && taskData.tasks)
                    setOpsTasks(taskData.tasks);
            }
        }
        catch (err) {
            pushToast(err instanceof Error ? err.message : 'Unable to reach Python API', 'error');
        }
        finally {
            setLoading(false);
        }
    }, [currentUser.department, currentUser.role, onAuthExpired, pushToast]);
    useEffect(() => {
        const allowed = getAllowedTabsForUser(currentUser);
        setActiveTab(allowed.includes(initialTab) ? initialTab : allowed[0]);
    }, [currentUser, initialTab]);
    useEffect(() => {
        void fetchState();
    }, [fetchState]);
    const handleGlobalSearchSubmit = (e) => {
        e.preventDefault();
        const q = globalSearch.trim().toLowerCase();
        if (!q)
            return;
        if (q.includes('inv') || q.includes('stock') || q.includes('steel') || q.includes('motor')) {
            setInventorySearch(q.includes('inv') || q.includes('stock') ? '' : q);
            setActiveTab('inventory');
        }
        else if (q.includes('proc') || q.includes('vendor') || q.includes('po-')) {
            setActiveTab('procurement');
        }
        else if (q.includes('ship') || q.includes('trans') || q.includes('truck') || q.includes('delay')) {
            setActiveTab('transport');
        }
        else if (q.includes('fin') || q.includes('invoice') || q.includes('pay')) {
            setActiveTab('finance');
        }
        else if (q.includes('app')) {
            setActiveTab('approvals');
        }
        else if (q.includes('agent') || q.includes('log')) {
            setActiveTab('agents');
        }
        else if (q.includes('op') || q.includes('prod') || q.includes('dispatch')) {
            setActiveTab('operations');
        }
        else {
            setActiveTab('orders');
        }
    };
    const handleOrderSubmit = async (e) => {
        e.preventDefault();
        if (submittingOrderRef.current)
            return;
        const parsedQty = Number(qty);
        if (!Number.isInteger(parsedQty) || parsedQty < 1 || parsedQty > 10000) {
            setOrderError('Quantity must be a whole number between 1 and 10,000.');
            return;
        }
        if (!dueDate || dueDate <= new Date().toISOString().slice(0, 10)) {
            setOrderError('Delivery deadline must be strictly in the future.');
            return;
        }
        if (!deliveryPlace.trim()) {
            setOrderError('Delivery place is required.');
            return;
        }
        setOrderError('');
        submittingOrderRef.current = true;
        setBusyAction('create_order');
        const idemKey = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        try {
            const trimmedPlace = deliveryPlace.trim();
            const matchesPin = selectedLocation.name.trim().toLowerCase() === trimmedPlace.toLowerCase();
            const res = await authFetch('/api/orders', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    product_id: productId,
                    qty: parsedQty,
                    due_date: dueDate,
                    delivery_place: trimmedPlace,
                    ...(matchesPin
                        ? {
                            delivery_lat: selectedLocation.lat,
                            delivery_lng: selectedLocation.lng,
                        }
                        : {}),
                    customer_name: customerName.trim() || 'Apex Industrial Corp',
                    idempotency_key: idemKey,
                }),
            });
            const data = (await res.json());
            if (!res.ok || !data.ok) {
                setOrderError(data.error || 'Order validation failed.');
                pushToast(data.error || 'Order creation failed', 'error');
                return;
            }
            if (data.state)
                setState(data.state);
            const oid = data.result?.order?.id || 'Order';
            pushToast(`${oid} verified in Inventory & orchestrated across all 6 agents (${data.result?.order?.status?.replace('_', ' ')}).`, 'success');
        }
        catch {
            setOrderError('Network error while contacting Python backend.');
            pushToast('Network error submitting order', 'error');
        }
        finally {
            submittingOrderRef.current = false;
            setBusyAction(null);
        }
    };
    const handleAdvanceOrder = async (orderId, action) => {
        setBusyAction(`advance_${orderId}`);
        try {
            const res = await authFetch(`/api/orders/${encodeURIComponent(orderId)}/advance`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action }),
            });
            const data = (await res.json());
            if (!res.ok || !data.ok) {
                pushToast(data.error || 'Stage transition blocked', 'error');
                return;
            }
            if (data.state)
                setState(data.state);
            const msgs = {
                receive_materials: `${orderId}: All materials received & Production scheduled.`,
                complete_production: `${orderId}: Production completed (100%) — ready for Quality Check.`,
                quality_check: `${orderId}: Quality inspection passed — cleared for Final Dispatch.`,
                dispatch_order: `${orderId}: Finished-goods dispatch created & vehicle assigned.`,
                confirm_delivery: `${orderId}: Customer delivery confirmed — Order COMPLETED!`,
            };
            pushToast(msgs[action], 'success');
        }
        finally {
            setBusyAction(null);
        }
    };
    const handleDecideApproval = async (approvalId, decision) => {
        const altVendorId = selectedAltVendor[approvalId];
        if (decision === 'change_vendor' && !altVendorId) {
            pushToast('Select an alternative vendor first before changing supplier.', 'error');
            return;
        }
        setBusyAction(`ap_${approvalId}`);
        try {
            const res = await authFetch(`/api/approvals/${encodeURIComponent(approvalId)}/decide`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    decision,
                    decided_by: managerName.trim() || 'Operations Manager',
                    note: approvalNotes[approvalId] || '',
                    alt_vendor_id: altVendorId,
                }),
            });
            const data = (await res.json());
            if (!res.ok || !data.ok) {
                pushToast(data.error || 'Approval action failed', 'error');
                return;
            }
            setApprovalNotes((prev) => {
                const next = { ...prev };
                delete next[approvalId];
                return next;
            });
            setSelectedAltVendor((prev) => {
                const next = { ...prev };
                delete next[approvalId];
                return next;
            });
            if (data.state)
                setState(data.state);
            const apRes = await authFetch('/api/departments/mongo-approvals');
            if (apRes.ok) {
                const apData = await apRes.json();
                if (apData.ok && apData.approvals)
                    setMongoApprovals(apData.approvals);
            }
            pushToast(`Approval ${approvalId} marked as ${decision.replace('_', ' ')} by ${managerName}.`, 'success');
        }
        catch {
            pushToast('Network error submitting approval decision.', 'error');
        }
        finally {
            setBusyAction(null);
        }
    };
    const handleShipmentStatus = async (shipmentId, newStatus) => {
        setBusyAction(`ship_status_${shipmentId}`);
        try {
            const res = await authFetch(`/api/shipments/${encodeURIComponent(shipmentId)}/status`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: newStatus }),
            });
            const data = (await res.json());
            if (!res.ok || !data.ok) {
                pushToast(data.error || 'Shipment update failed', 'error');
                return;
            }
            if (data.state)
                setState(data.state);
            pushToast(`Shipment ${shipmentId} updated to ${newStatus}.`, 'success');
        }
        finally {
            setBusyAction(null);
        }
    };
    const handleSimulateDelay = async (shipmentId, days) => {
        setBusyAction(`delay_${shipmentId}`);
        try {
            const res = await authFetch('/api/simulate/delay', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ shipment_id: shipmentId, delay_days: days }),
            });
            const data = (await res.json());
            if (!res.ok || !data.ok) {
                pushToast(data.error || 'Delay simulation failed', 'error');
                return;
            }
            if (data.state)
                setState(data.state);
            const cap = data.simulation?.cascade_approval;
            pushToast(cap
                ? `DELAY CASCADE on ${shipmentId} (+${days}d): created mandatory ${cap.entity_type.replace('_', ' ')} approval ${cap.id}!`
                : `Simulated +${days}d delay on ${shipmentId}.`, data.simulation?.deadline_breached ? 'error' : 'info');
        }
        finally {
            setBusyAction(null);
        }
    };
    const handleRunAgents = async () => {
        setBusyAction('run_agents');
        try {
            const res = await authFetch('/api/agents/run', { method: 'POST' });
            const data = (await res.json());
            if (!res.ok || !data.ok) {
                pushToast('Failed to run multi-agent sweep', 'error');
                return;
            }
            if (data.state)
                setState(data.state);
            pushToast(`6-Agent Sweep Complete: ${data.sweep?.active_orders ?? 0} active orders, ` +
                `${data.sweep?.inventory_alerts ?? 0} stock alerts, ${data.sweep?.finance_anomalies ?? 0} finance anomalies.`, 'success');
        }
        finally {
            setBusyAction(null);
        }
    };
    const handleRunWhatIf = async () => {
        setBusyAction('whatif');
        try {
            const res = await authFetch('/api/simulate/whatif', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ delay_days: whatIfDelay, shortage_pct: whatIfShortage }),
            });
            const data = (await res.json());
            if (!res.ok || !data.ok) {
                pushToast(data.error || 'What-If simulation failed', 'error');
                return;
            }
            if (data.simulation)
                setWhatIfResult(data.simulation);
            if (data.state)
                setState(data.state);
            pushToast(`Python What-If Simulation completed (${data.simulation?.risk_tier} risk).`, 'info');
        }
        finally {
            setBusyAction(null);
        }
    };
    const handleResetDemo = async () => {
        setBusyAction('reset');
        try {
            const res = await authFetch('/api/reset', { method: 'POST' });
            const data = (await res.json());
            if (!res.ok || !data.ok) {
                pushToast(data.error || 'Only Administrators can reset the database.', 'error');
                return;
            }
            if (data.state)
                setState(data.state);
            setWhatIfResult(null);
            setApprovalNotes({});
            setSelectedAltVendor({});
            await fetchState();
            pushToast('Enterprise demo dataset (SQLite + MongoDB) reset cleanly.', 'success');
        }
        catch {
            pushToast('Network error resetting demo dataset.', 'error');
        }
        finally {
            setBusyAction(null);
        }
    };
    const handleAdjustStock = async (e) => {
        e.preventDefault();
        setBusyAction('adj_stock');
        try {
            const res = await authFetch('/api/departments/inventory/adjust', {
                method: 'POST',
                body: JSON.stringify({
                    material_code: adjMaterial,
                    delta_qty: Number(adjDelta),
                    reason: adjReason,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) {
                pushToast(data.error || 'Stock adjustment failed', 'error');
                return;
            }
            pushToast(`Adjusted ${data.material_code} -> ${data.on_hand} units (logged in audit trail).`, 'success');
            await fetchState();
        }
        finally {
            setBusyAction(null);
        }
    };
    const handleCreateProcurementReq = async (e) => {
        e.preventDefault();
        setBusyAction('proc_req');
        try {
            const res = await authFetch('/api/departments/procurement/request', {
                method: 'POST',
                body: JSON.stringify({
                    material_code: procMat,
                    vendor_id: procVendor,
                    qty: Number(procQty),
                    amount: Number(procAmount),
                    note: procNote,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) {
                pushToast(data.error || 'Procurement request failed', 'error');
                return;
            }
            setProcNote('');
            pushToast(`Procurement request ${data.approval?.entity_id} submitted for approval.`, 'success');
            await fetchState();
        }
        finally {
            setBusyAction(null);
        }
    };
    const handleCreatePaymentReq = async (e) => {
        e.preventDefault();
        setBusyAction('fin_req');
        try {
            const res = await authFetch('/api/departments/finance/payment-request', {
                method: 'POST',
                body: JSON.stringify({
                    vendor_name: finVendor,
                    invoice_no: finInvoice,
                    amount: Number(finAmount),
                    note: finNote,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) {
                pushToast(data.error || 'Payment request failed', 'error');
                return;
            }
            setFinNote('');
            pushToast(`Finance payment request ${data.approval?.entity_id} submitted.`, 'success');
            await fetchState();
        }
        finally {
            setBusyAction(null);
        }
    };
    const handleCreateOpsTask = async (e) => {
        e.preventDefault();
        if (!newTaskTitle.trim())
            return;
        setBusyAction('ops_task');
        try {
            const res = await authFetch('/api/departments/operations/tasks', {
                method: 'POST',
                body: JSON.stringify({
                    title: newTaskTitle.trim(),
                    description: newTaskDesc.trim(),
                    priority: newTaskPriority,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) {
                pushToast(data.error || 'Task creation failed', 'error');
                return;
            }
            setNewTaskTitle('');
            setNewTaskDesc('');
            pushToast(`Task ${data.task?.task_code} created & audited.`, 'success');
            await fetchState();
        }
        finally {
            setBusyAction(null);
        }
    };
    const handleUpdateOpsTask = async (taskId, status) => {
        setBusyAction(`task_${taskId}`);
        try {
            const res = await authFetch(`/api/departments/operations/tasks/${taskId}`, {
                method: 'PATCH',
                body: JSON.stringify({ status }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) {
                pushToast(data.error || 'Task update failed', 'error');
                return;
            }
            pushToast(`Task updated to ${status.replace('_', ' ')}.`, 'success');
            await fetchState();
        }
        finally {
            setBusyAction(null);
        }
    };
    const handleMongoApprovalDecision = async (approvalId, decision) => {
        setBusyAction(`map_${approvalId}`);
        try {
            const res = await authFetch(`/api/approvals/${encodeURIComponent(approvalId)}/${decision}`, {
                method: 'POST',
                body: JSON.stringify({ note: approvalNotes[approvalId] || '' }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) {
                pushToast(data.error || 'Approval action failed', 'error');
                return;
            }
            pushToast(`Request ${decision === 'approve' ? 'approved' : 'rejected'}.`, 'success');
            await fetchState();
        }
        finally {
            setBusyAction(null);
        }
    };
    const allNavItems = [
        { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4"/> },
        { id: 'agents', label: 'AI Agents', icon: <Bot className="h-4 w-4"/> },
        {
            id: 'orders',
            label: 'Orders',
            icon: <Package className="h-4 w-4"/>,
            badge: state?.kpis.total_orders,
        },
        {
            id: 'inventory',
            label: 'Inventory',
            icon: <Boxes className="h-4 w-4"/>,
            badge: state?.kpis.inventory,
        },
        { id: 'procurement', label: 'Procurement', icon: <ShoppingCart className="h-4 w-4"/> },
        {
            id: 'transport',
            label: 'Transport',
            icon: <Truck className="h-4 w-4"/>,
            badge: state?.kpis.in_transit,
        },
        {
            id: 'finance',
            label: 'Finance',
            icon: <IndianRupee className="h-4 w-4"/>,
            badge: state?.finance_summary.total_anomalies,
        },
        { id: 'operations', label: 'Operations', icon: <Factory className="h-4 w-4"/> },
        {
            id: 'approvals',
            label: 'Approvals',
            icon: <ClipboardCheck className="h-4 w-4"/>,
            badge: state?.kpis.pending,
        },
        { id: 'reports', label: 'Reports & Docs', icon: <FileText className="h-4 w-4"/> },
    ];
    const navItems = allNavItems.filter((item) => allowedTabs.includes(item.id));
    const statusBadgeClass = (status) => {
        const s = status.toLowerCase();
        if ([
            'completed',
            'delivered',
            'approved',
            'in stock',
            'arrived',
            'received',
            'low',
            'quality_checked',
            'success',
            'ok',
        ].includes(s)) {
            return 'bg-emerald-50 text-emerald-700 border-emerald-200';
        }
        if ([
            'in_production',
            'production_completed',
            'dispatched',
            'in_transit',
            'in transit',
            'planned',
            'info',
        ].includes(s)) {
            return 'bg-indigo-50 text-indigo-700 border-indigo-200';
        }
        if ([
            'pending_approval',
            'pending',
            'low stock',
            'below safety level',
            'medium',
            'on_hold',
            'warning',
        ].includes(s)) {
            return 'bg-amber-50 text-amber-700 border-amber-200';
        }
        return 'bg-rose-50 text-rose-700 border-rose-200';
    };
    // Derived metrics for visualizations
    const totalStockUnits = state
        ? state.inventory.reduce((acc, m) => acc + m.on_hand, 0)
        : 0;
    const totalStockValue = state
        ? state.inventory.reduce((acc, m) => acc + m.on_hand * m.unit_cost, 0)
        : 0;
    const inStockCount = state
        ? state.inventory.filter((m) => m.stock_status === 'In Stock').length
        : 0;
    const lowStockCount = state
        ? state.inventory.filter((m) => m.stock_status === 'Low Stock' || m.stock_status === 'Below Safety Level').length
        : 0;
    const outOfStockCount = state
        ? state.inventory.filter((m) => m.stock_status === 'Out of Stock').length
        : 0;
    const warehouseHealthPct = state && state.inventory.length > 0
        ? Math.round((inStockCount / state.inventory.length) * 100)
        : 94;
    const delayedShipmentsCount = state
        ? state.shipments.filter((s) => s.status === 'Delayed' || s.delay_days > 0).length
        : 0;
    const activeShipments = state
        ? state.shipments.filter((s) => s.status !== 'Cancelled' && s.status !== 'Arrived')
        : [];
    const latestShipment = activeShipments[0] || state?.shipments[0];
    const pendingApprovals = state
        ? state.approvals.filter((a) => a.status === 'pending')
        : [];
    const decidedApprovals = state
        ? state.approvals.filter((a) => a.status !== 'pending')
        : [];
    const filteredInventory = state
        ? state.inventory.filter((m) => {
            const q = inventorySearch.trim().toLowerCase();
            if (!q)
                return true;
            return (m.code.toLowerCase().includes(q) ||
                m.name.toLowerCase().includes(q) ||
                m.stock_status.toLowerCase().includes(q));
        })
        : [];
    const orderedAgentLogs = state
        ? (() => {
            const maxOrderSeq = {};
            for (const row of state.agent_log) {
                const key = row.order_id || `__sys_${row.id}`;
                if (maxOrderSeq[key] === undefined || row.id > maxOrderSeq[key]) {
                    maxOrderSeq[key] = row.id;
                }
            }
            return [...state.agent_log].sort((a, b) => {
                const ka = a.order_id || `__sys_${a.id}`;
                const kb = b.order_id || `__sys_${b.id}`;
                if (maxOrderSeq[kb] !== maxOrderSeq[ka]) {
                    return maxOrderSeq[kb] - maxOrderSeq[ka];
                }
                return a.id - b.id;
            });
        })()
        : [];
    const filteredAgentLogs = orderedAgentLogs.filter((l) => agentFilter === 'ALL' || l.agent_name === agentFilter);
    const distinctAgents = state
        ? ['ALL', ...Array.from(new Set(state.agent_log.map((l) => l.agent_name)))]
        : ['ALL'];
    const renderSidebarContent = () => (<div className="flex h-full flex-col">
      {/* Brand Header */}
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
        <button type="button" onClick={onBackHome} className="flex items-center gap-2.5 text-left cursor-pointer">
          <NexusLogoMark className="h-9 w-10 shrink-0"/>
          <div>
            <div className="font-display font-extrabold text-[17px] tracking-wide text-white leading-tight">
              NEXUS OPS
            </div>
            <div className="text-[10px] font-medium text-indigo-200/80">
              Automate &middot; Coordinate &middot; Optimize
            </div>
          </div>
        </button>
        <button type="button" onClick={() => setMobileSidebarOpen(false)} aria-label="Close navigation" className="lg:hidden rounded-lg p-1.5 text-indigo-200 hover:bg-white/10 cursor-pointer">
          <X className="h-5 w-5"/>
        </button>
      </div>

      {/* Navigation Links (No Download ZIP / HTML UI buttons) */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
            const active = activeTab === item.id;
            return (<button key={item.id} type="button" onClick={() => {
                    setActiveTab(item.id);
                    setMobileSidebarOpen(false);
                }} className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13.5px] font-semibold transition-all cursor-pointer ${active
                    ? 'bg-gradient-to-r from-[#7c3aed] via-[#5b46f6] to-[#2563eb] text-white shadow-[0_8px_24px_rgba(124,58,237,0.48)]'
                    : 'text-indigo-100/80 hover:bg-white/10 hover:text-white'}`}>
              <span className="flex items-center gap-2.5">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (<span className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${item.id === 'approvals' || item.id === 'finance'
                        ? 'bg-rose-500 text-white'
                        : active
                            ? 'bg-white/25 text-white'
                            : 'bg-white/10 text-indigo-100'}`}>
                  {item.badge}
                </span>)}
            </button>);
        })}
      </nav>

      {/* Bottom Back to Homepage + Live Status */}
      <div className="p-3.5 border-t border-white/10 space-y-2">
        <div className="rounded-2xl border border-indigo-400/25 bg-white/[0.06] p-3">
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <Sparkles className="h-4 w-4 text-sky-300"/>
            <span>6 AI Agents Active</span>
          </div>
          <p className="mt-1 text-[11px] text-indigo-200/80 leading-snug">
            Signed in as @{currentUser.username} ({currentUser.department_role || currentUser.role}).
          </p>
        </div>

        {currentUser.role === 'admin' && onOpenAdminDashboard && (<button type="button" onClick={onOpenAdminDashboard} className="nexus-purple-btn w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-white cursor-pointer">
            <ShieldCheck className="h-3.5 w-3.5"/>
            Admin Monitor Console
          </button>)}

        <button type="button" onClick={onBackHome} className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/15 transition-colors cursor-pointer">
          <ArrowLeft className="h-3.5 w-3.5"/>
          Back to Homepage
        </button>

        <button type="button" onClick={() => void onLogout()} className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-200 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 transition-colors cursor-pointer">
          <LogOut className="h-3.5 w-3.5"/>
          Sign Out
        </button>
      </div>
    </div>);
    return (<div className="min-h-screen nexus-page-bg text-[#091138] flex">
      {/* Desktop Midnight-Purple Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 nexus-sidebar-bg text-white flex-col sticky top-0 h-screen shadow-[8px_0_32px_rgba(15,23,82,0.22)]">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileSidebarOpen && (<div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-[#060b28]/60 backdrop-blur-sm" onClick={() => setMobileSidebarOpen(false)}/>
          <aside className="relative z-10 w-64 max-w-[82vw] nexus-sidebar-bg text-white h-full shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>)}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Luminous Control Header */}
        <header className="sticky top-0 z-30 border-b border-indigo-200/70 bg-white/80 backdrop-blur-xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3 flex-1 min-w-[220px] max-w-lg">
            <button type="button" onClick={() => setMobileSidebarOpen(true)} aria-label="Open menu" className="lg:hidden flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-200 bg-white text-[#091138] cursor-pointer">
              <Menu className="h-5 w-5"/>
            </button>

            <form onSubmit={handleGlobalSearchSubmit} className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-indigo-400"/>
              <input type="text" value={globalSearch} onChange={(e) => setGlobalSearch(e.target.value)} placeholder="Search anything... (Orders, Stock, Vendors, Shipments)" className="w-full rounded-full border border-indigo-200/80 bg-[#f6f8ff] pl-10 pr-4 py-2 text-xs sm:text-[13px] text-[#091138] placeholder:text-slate-400 focus:border-[#6366f1] focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"/>
            </form>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"/>
              System Online
            </span>

            <button type="button" onClick={() => void handleRunAgents()} disabled={busyAction !== null} className="nexus-purple-btn inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-55 cursor-pointer">
              <Play className="h-3.5 w-3.5"/>
              <span>{busyAction === 'run_agents' ? 'Running...' : 'Run AI Agents'}</span>
            </button>

            <button type="button" onClick={() => void fetchState()} disabled={busyAction !== null} title="Refresh live operational telemetry" className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-[#312e81] hover:bg-indigo-50 cursor-pointer">
              <RefreshCw className="h-3.5 w-3.5"/>
              <span className="hidden md:inline">Refresh</span>
            </button>

            {currentUser.role === 'admin' && (<button type="button" onClick={() => void handleResetDemo()} disabled={busyAction !== null} title="Reset demo database" className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-[#312e81] hover:bg-indigo-50 cursor-pointer">
                <RotateCcw className="h-3.5 w-3.5"/>
                <span className="hidden md:inline">Reset Demo</span>
              </button>)}

            <button type="button" onClick={() => setActiveTab('approvals')} aria-label="View Pending Approvals" className="relative flex h-9 w-9 items-center justify-center rounded-full border border-indigo-200 bg-white text-[#4f46e5] hover:bg-indigo-50 cursor-pointer">
              <Bell className="h-4 w-4"/>
              {(state?.kpis.pending ?? 0) > 0 && (<span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {state?.kpis.pending}
                </span>)}
            </button>

            <div className="hidden xl:flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white pl-1.5 pr-3 py-1">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#7c3aed] to-[#2563eb] text-xs font-bold text-white">
                {currentUser.name.slice(0, 2).toUpperCase()}
              </span>
              <div className="leading-tight">
                <div className="text-[11.5px] font-bold text-[#091138]">{currentUser.name}</div>
                <div className="text-[10px] text-slate-500">
                  {currentUser.department_role || currentUser.role}
                </div>
              </div>
            </div>

            <button type="button" onClick={() => void onLogout()} title="Sign Out" className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer">
              <LogOut className="h-3.5 w-3.5"/>
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        {/* Floating Toasts */}
        {toasts.length > 0 && (<div className="fixed bottom-5 right-5 z-50 space-y-2 max-w-md">
            {toasts.map((t) => (<div key={t.id} className={`px-4 py-3 rounded-2xl border text-xs font-semibold shadow-xl backdrop-blur-md ${t.tone === 'success'
                    ? 'bg-emerald-950/95 border-emerald-400/50 text-emerald-100'
                    : t.tone === 'error'
                        ? 'bg-rose-950/95 border-rose-400/50 text-rose-100'
                        : 'bg-[#120c3c]/95 border-indigo-400/50 text-indigo-100'}`}>
                {t.message}
              </div>))}
          </div>)}

        {/* Main Workspace Body */}
        <main className="flex-1 p-4 sm:p-6 space-y-5 overflow-y-auto">
          {loading || !state ? (<div className="nexus-glass-card rounded-3xl p-12 text-center text-indigo-700 font-semibold">
              Loading live operational telemetry (SQLite + MongoDB) from Python multi-agent backend...
            </div>) : (<>
              {focusedAgent && focusedAgent.tab === activeTab && (() => {
                const matchingLogs = (state.agent_log || []).filter((l) => l.agent_name === focusedAgent.agentName);
                const latestLog = focusedAgent.log || matchingLogs[0];
                const latestOrder = state.orders?.[0];
                return (
                  <div className="nexus-glass-card rounded-2xl p-4 border-l-4 border-l-[#7c3aed] flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-[#5b46f6]">
                          <Bot className="h-3.5 w-3.5"/>
                          {focusedAgent.agentName} &middot; Live Decision Reason
                        </span>
                        {latestLog?.order_id && (<span className="font-mono text-xs font-bold text-slate-600">
                            Order {latestLog.order_id}
                          </span>)}
                        {!latestLog?.order_id && latestOrder && (<span className="font-mono text-xs font-semibold text-slate-500">
                            Latest Order {latestOrder.id}
                          </span>)}
                        {latestLog?.action && (<span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-slate-700">
                            {latestLog.action}
                          </span>)}
                      </div>
                      <p className="text-xs sm:text-[13px] font-semibold text-[#091138]">
                        {latestLog ? latestLog.message : `${focusedAgent.agentName} is active and synchronized across live operations.`}
                      </p>
                      {latestLog?.output_json && latestLog.output_json !== '{}' && (<div className="font-mono text-[10.5px] text-indigo-700 bg-indigo-50/80 rounded-lg px-2.5 py-1 inline-block max-w-full truncate">
                          Telemetry: {latestLog.output_json}
                        </div>)}
                    </div>
                    <button type="button" onClick={() => setFocusedAgent(null)} aria-label="Dismiss agent reason" className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-indigo-50 cursor-pointer">
                      Dismiss
                    </button>
                  </div>
                );
              })()}
              {/* ============================================================
                1. DASHBOARD OVERVIEW TAB
               ============================================================ */}
              {activeTab === 'overview' && (<div className="space-y-5">
                  {/* Welcome Skyline Banner */}
                  <div className="relative overflow-hidden rounded-[26px] border border-white/90 bg-gradient-to-r from-[#eef2ff] via-[#e4e8ff] to-[#c7d2fe] p-5 sm:p-6 shadow-[0_14px_38px_rgba(79,70,229,0.12)]">
                    <img src="/assets/hero-hq-scene.png" alt="Enterprise operations skyline" className="pointer-events-none absolute inset-y-0 right-0 h-full w-full sm:w-[68%] object-cover object-center opacity-55"/>
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#eef2ff] via-[#eef2ff]/90 to-[#312e81]/30"/>
                    <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#5b46f6]">
                          Enterprise Ops Control Tower
                        </p>
                        <h1 className="mt-0.5 font-display text-2xl sm:text-3xl font-extrabold text-[#091138]">
                          Welcome Back, {currentUser.name.split(' ')[0]}!
                        </h1>
                        <p className="mt-1 text-xs sm:text-sm font-medium text-[#36416c]">
                          Live Python orchestration across Inventory, Procurement, Transport, Finance &amp; Operations (SQLite + MongoDB).
                        </p>
                      </div>
                      <div className="nexus-cta-dark-card rounded-2xl px-5 py-3.5 text-white border border-indigo-300/30">
                        <div className="font-display text-sm sm:text-base font-bold italic leading-snug">
                          Smarter Decisions.
                          <br />
                          Greater Efficiency.
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 5 Sparkline KPI Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                    {[
                    {
                        label: 'Total Order Revenue',
                        value: formatINR(state.kpis.revenue),
                        sub: `${state.kpis.total_orders} tracked orders`,
                        color: '#10b981',
                        points: [28, 36, 42, 40, 56, 62, 74],
                        icon: <IndianRupee className="h-4 w-4 text-emerald-600"/>,
                        bg: 'bg-emerald-100',
                        target: 'finance',
                    },
                    {
                        label: 'Active Orders',
                        value: String(state.kpis.orders),
                        sub: `${state.kpis.at_risk} at risk`,
                        color: '#7c3aed',
                        points: [18, 25, 22, 34, 38, 45, 52],
                        icon: <Package className="h-4 w-4 text-violet-600"/>,
                        bg: 'bg-violet-100',
                        target: 'orders',
                    },
                    {
                        label: 'Active Shipments',
                        value: String(state.kpis.in_transit),
                        sub: delayedShipmentsCount > 0 ? `${delayedShipmentsCount} delayed` : 'All routes moving',
                        color: '#2563eb',
                        points: [20, 28, 30, 35, 34, 42, 48],
                        icon: <Truck className="h-4 w-4 text-blue-600"/>,
                        bg: 'bg-blue-100',
                        target: 'transport',
                    },
                    {
                        label: 'Inventory Health',
                        value: `${warehouseHealthPct}%`,
                        sub: `${state.kpis.inventory} shortage alert(s)`,
                        color: '#f59e0b',
                        points: [72, 75, 79, 82, 80, 86, warehouseHealthPct],
                        icon: <Boxes className="h-4 w-4 text-amber-600"/>,
                        bg: 'bg-amber-100',
                        target: 'inventory',
                    },
                    {
                        label: 'Pending Approvals',
                        value: String(state.kpis.pending),
                        sub: `${state.finance_summary.total_anomalies} finance flags`,
                        color: '#e11d48',
                        points: [2, 4, 3, 5, 4, 6, Math.max(state.kpis.pending, 1)],
                        icon: <AlertTriangle className="h-4 w-4 text-rose-600"/>,
                        bg: 'bg-rose-100',
                        target: 'approvals',
                    },
                ].map((kpi) => (<button key={kpi.label} type="button" onClick={() => setActiveTab(kpi.target)} className="nexus-glass-card rounded-2xl p-4 text-left transition-all hover:-translate-y-0.5 hover:border-indigo-300 cursor-pointer">
                        <div className="flex items-center justify-between">
                          <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${kpi.bg}`}>
                            {kpi.icon}
                          </span>
                          <MiniSparkline color={kpi.color} points={kpi.points}/>
                        </div>
                        <div className="mt-3 text-xs font-semibold text-slate-500">{kpi.label}</div>
                        <div className="mt-0.5 font-display text-xl font-extrabold text-[#091138] tabular-nums">
                          {kpi.value}
                        </div>
                        <div className="mt-0.5 text-[11px] font-semibold text-indigo-600">{kpi.sub}</div>
                      </button>))}
                  </div>

                  {/* Middle Row: Live Operations Map + AI Agents Status + Quick Actions */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                    <div className="xl:col-span-6">
                      <LiveOperationsMap warehouseHealthPct={warehouseHealthPct} activeShipments={activeShipments.length} delayedCount={delayedShipmentsCount} latestEta={latestShipment?.eta_date || 'On Schedule'} latestVendor={latestShipment?.vendor_name || 'Tata Steel Supply'} onNavigate={(dest) => setActiveTab(dest)}/>
                    </div>

                    {/* AI Agents Status */}
                    <div className="xl:col-span-3 nexus-glass-card rounded-2xl p-4 flex flex-col justify-between">
                      <div className="flex items-center justify-between mb-2">
                        <h2 className="font-display text-sm font-bold text-[#091138] flex items-center gap-1.5">
                          <Sparkles className="h-4 w-4 text-[#7c3aed]"/>
                          AI Agents Status
                        </h2>
                        <button type="button" onClick={() => setActiveTab('agents')} className="text-[11px] font-bold text-[#4f46e5] hover:underline cursor-pointer">
                          View All &rarr;
                        </button>
                      </div>
                      <div className="space-y-2">
                        {[
                    { name: 'Inventory Agent', desc: 'BOM & stock reservations', tab: 'inventory', color: '#3b82f6' },
                    { name: 'Procurement Agent', desc: 'Vendor scoring & MOQ', tab: 'procurement', color: '#7c3aed' },
                    { name: 'Transport Agent', desc: 'Fleet sizing & ETA cascade', tab: 'transport', color: '#0ea5e9' },
                    { name: 'Finance Agent', desc: 'Duplicate & >15% audit', tab: 'finance', color: '#f59e0b' },
                    { name: 'Operations Agent', desc: 'Production & QA dispatch', tab: 'operations', color: '#10b981' },
                    { name: 'Orchestrator Agent', desc: 'Transactional SQLite sync', tab: 'agents', color: '#6366f1' },
                ].map((ag) => (<button key={ag.name} type="button" onClick={() => redirectToAgent(ag.tab, ag.name)} className="w-full flex items-center justify-between gap-2 rounded-xl border border-indigo-100/80 bg-white/80 px-3 py-2 text-left hover:bg-indigo-50/80 transition-colors cursor-pointer">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#091138] truncate">{ag.name}</div>
                              <div className="text-[10.5px] text-slate-500 truncate">{ag.desc}</div>
                            </div>
                            <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              Active
                            </span>
                          </button>))}
                      </div>
                    </div>

                    {/* Quick Actions + Alerts */}
                    <div className="xl:col-span-3 flex flex-col gap-4">
                      <div className="nexus-glass-card rounded-2xl p-4">
                        <h2 className="font-display text-sm font-bold text-[#091138] mb-3">
                          Quick Actions
                        </h2>
                        <div className="grid grid-cols-2 gap-2">
                          {[
                    { label: 'New Order', icon: <Plus className="h-4 w-4 text-violet-600"/>, action: () => setActiveTab('orders') },
                    { label: 'Check Stock', icon: <Boxes className="h-4 w-4 text-blue-600"/>, action: () => setActiveTab('inventory') },
                    { label: 'Run Agents', icon: <Bot className="h-4 w-4 text-indigo-600"/>, action: () => void handleRunAgents() },
                    { label: 'Approvals', icon: <ClipboardCheck className="h-4 w-4 text-amber-600"/>, action: () => setActiveTab('approvals') },
                    { label: 'Run What-If', icon: <SlidersHorizontal className="h-4 w-4 text-fuchsia-600"/>, action: () => void handleRunWhatIf() },
                    { label: 'Reports', icon: <FileText className="h-4 w-4 text-emerald-600"/>, action: () => setActiveTab('reports') },
                ].map((q) => (<button key={q.label} type="button" onClick={q.action} className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-indigo-100 bg-white/85 py-3 px-2 text-xs font-bold text-[#091138] hover:border-indigo-300 hover:bg-indigo-50/70 transition-all cursor-pointer">
                              {q.icon}
                              <span>{q.label}</span>
                            </button>))}
                        </div>
                      </div>

                      <div className="nexus-glass-card rounded-2xl p-4 flex-1">
                        <div className="flex items-center justify-between mb-2">
                          <h2 className="font-display text-sm font-bold text-[#091138]">
                            Live Alerts
                          </h2>
                          <button type="button" onClick={() => setActiveTab('approvals')} className="text-[11px] font-bold text-[#4f46e5] hover:underline cursor-pointer">
                            Queue &rarr;
                          </button>
                        </div>
                        <div className="space-y-2">
                          {pendingApprovals.slice(0, 3).map((ap) => (<button key={ap.id} type="button" onClick={() => setActiveTab('approvals')} className="w-full rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-left hover:bg-amber-50 cursor-pointer">
                              <div className="text-[11.5px] font-bold text-[#091138] truncate">
                                {ap.title}
                              </div>
                              <div className="text-[10.5px] text-amber-800">
                                {ap.id} &middot; {formatINR(ap.amount)} &middot; {ap.risk_level.toUpperCase()}
                              </div>
                            </button>))}
                          {pendingApprovals.length === 0 && (<div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs font-semibold text-emerald-700">
                              All human approvals cleared. Operations healthy.
                            </div>)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Row: Business Analytics + AI What-If Simulator + NEXUS AI Robot Briefing */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    {/* Operations Multi-Line Chart */}
                    <div className="lg:col-span-5 nexus-glass-card rounded-2xl p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div>
                          <h2 className="font-display text-sm font-bold text-[#091138]">
                            Operations Overview
                          </h2>
                          <div className="mt-1 flex items-center gap-3 text-[11px] font-semibold text-slate-500">
                            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-blue-600"/> Orders</span>
                            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-violet-600"/> Deliveries</span>
                            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500"/> Production</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 rounded-full bg-indigo-50 p-1">
                          {['7D', '30D', '90D', '1Y'].map((r) => (<button key={r} type="button" onClick={() => setChartRange(r)} className={`rounded-full px-2.5 py-1 text-[11px] font-bold cursor-pointer ${chartRange === r
                        ? 'bg-[#5b46f6] text-white shadow-sm'
                        : 'text-slate-600 hover:text-[#091138]'}`}>
                              {r}
                            </button>))}
                        </div>
                      </div>
                      <OperationsMultiLineChart range={chartRange} ordersBoost={state.kpis.total_orders} shipmentsBoost={state.shipments.length}/>
                    </div>

                    {/* Python AI What-If Simulator */}
                    <div className="lg:col-span-4 nexus-glass-card rounded-2xl p-5 flex flex-col justify-between space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="font-display text-sm font-bold text-[#091138] flex items-center gap-1.5">
                          <SlidersHorizontal className="h-4 w-4 text-[#7c3aed]"/>
                          AI What-If Simulator
                        </h2>
                        <span className="text-[11px] font-bold text-indigo-600">Python Engine</span>
                      </div>

                      <div className="space-y-3">
                        <div>
                          <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                            <span>Supplier Delay Shock</span>
                            <span className="font-mono text-[#6d28d9]">+{whatIfDelay} Days</span>
                          </div>
                          <input type="range" min={1} max={30} value={whatIfDelay} onChange={(e) => setWhatIfDelay(Number(e.target.value))} className="w-full accent-[#6d28d9]"/>
                        </div>
                        <div>
                          <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                            <span>Raw Material Shortage</span>
                            <span className="font-mono text-amber-600">{whatIfShortage}%</span>
                          </div>
                          <input type="range" min={0} max={80} step={5} value={whatIfShortage} onChange={(e) => setWhatIfShortage(Number(e.target.value))} className="w-full accent-[#4f46e5]"/>
                        </div>
                        <button type="button" onClick={() => void handleRunWhatIf()} disabled={busyAction === 'whatif'} className="nexus-purple-btn w-full rounded-full py-2.5 text-xs font-bold text-white cursor-pointer">
                          {busyAction === 'whatif' ? 'Simulating in Python...' : 'Run Simulation →'}
                        </button>
                      </div>

                      {whatIfResult && (<div className="rounded-xl border border-indigo-200 bg-indigo-50/75 p-3 space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-600">Predicted Impact</span>
                            <span className={`px-2 py-0.5 rounded-full border text-[10.5px] font-bold ${statusBadgeClass(whatIfResult.risk_tier)}`}>
                              {whatIfResult.risk_tier} RISK
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5 text-center font-mono">
                            <div className="rounded-lg bg-white p-1.5 border border-indigo-100">
                              <div className="text-[10px] text-slate-500">Delay</div>
                              <div className="font-bold text-amber-600">+{whatIfResult.delay_impact_pct}%</div>
                            </div>
                            <div className="rounded-lg bg-white p-1.5 border border-indigo-100">
                              <div className="text-[10px] text-slate-500">Sales</div>
                              <div className="font-bold text-rose-600">-{whatIfResult.sales_risk_pct}%</div>
                            </div>
                            <div className="rounded-lg bg-white p-1.5 border border-indigo-100">
                              <div className="text-[10px] text-slate-500">Cost</div>
                              <div className="font-bold text-indigo-700">+{whatIfResult.cost_increase_pct}%</div>
                            </div>
                          </div>
                          <div className="text-[11px] font-semibold text-[#091138]">
                            Extra Cost: <span className="font-mono text-[#5b46f6]">{formatINR(whatIfResult.extra_cost_rs)}</span>
                          </div>
                          <p className="text-[11px] text-slate-600 leading-snug">{whatIfResult.recommendation}</p>
                        </div>)}
                    </div>

                    {/* NEXUS OPS AI Companion + Executive Summary */}
                    <div className="lg:col-span-3 nexus-cta-dark-card relative overflow-hidden rounded-2xl p-5 text-white flex flex-col justify-between">
                      <img src="/assets/nexus-robot.png" alt="NEXUS OPS AI Enterprise Partner" className="pointer-events-none absolute -right-4 bottom-0 h-44 w-auto object-contain opacity-85"/>
                      <div className="relative z-10 max-w-[82%]">
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold text-sky-200">
                          Engine: {state.ai_summary.mode}
                        </span>
                        <h3 className="mt-2 font-display text-base font-extrabold leading-tight">
                          NEXUS OPS Executive Briefing
                        </h3>
                        <p className="mt-2 text-[11.5px] leading-relaxed text-indigo-100/90">
                          {state.ai_summary.text}
                        </p>
                      </div>
                      <button type="button" onClick={() => setActiveTab('orders')} className="relative z-10 mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#091138] shadow-md hover:bg-indigo-50 cursor-pointer">
                        Manage Orders &rarr;
                      </button>
                    </div>
                  </div>
                </div>)}

              {/* ============================================================
                2. AI AGENTS & STRUCTURED LOG TAB
               ============================================================ */}
              {activeTab === 'agents' && (<div className="space-y-5">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-5 nexus-cta-dark-card rounded-3xl p-6 text-white flex flex-col items-center justify-center">
                      <h2 className="font-display text-base font-bold mb-1">
                        Multi-Agent Neural Mesh
                      </h2>
                      <p className="text-xs text-indigo-200/80 mb-3 text-center">
                        Click any specialist agent node to open its department console
                      </p>
                      <AgentOrbitHubSvg onSelectAgent={(dest, agentName) => redirectToAgent(dest, agentName || 'Orchestrator Agent')}/>
                    </div>

                    <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {[
                    {
                        name: 'Inventory Agent',
                        role: 'BOM Explosion & Reservations',
                        detail: 'Calculates Required = BOM × Qty, Available = On Hand - Reserved, checks safety stock, and prevents double reservation via unique SQLite keys.',
                        tab: 'inventory',
                    },
                    {
                        name: 'Procurement Agent',
                        role: 'Weighted Supplier Selection',
                        detail: 'Scores vendors on Price, Lead Time, MOQ, Reliability & Deadline Feasibility with logged trade-off reasoning and backup sourcing.',
                        tab: 'procurement',
                    },
                    {
                        name: 'Transport Agent',
                        role: 'Fleet Sizing & Delay Cascade',
                        detail: 'Groups POs by vendor into shipments, computes multi-trip truck sizing, freight, ETAs, and runs delay cascade re-sourcing.',
                        tab: 'transport',
                    },
                    {
                        name: 'Finance Agent',
                        role: 'Invoice Audit & Risk Controls',
                        detail: 'Flags duplicate invoices, >15% overpriced variances, and >30 days unpaid payables, creating mandatory payment-hold approvals.',
                        tab: 'finance',
                    },
                    {
                        name: 'Operations Agent',
                        role: 'Production, QA & Final Dispatch',
                        detail: 'Enforces strict material arrival before production, tracks progress & slack days, runs QA checks, and dispatches finished goods.',
                        tab: 'operations',
                    },
                    {
                        name: 'Orchestrator Agent',
                        role: 'Transactional Workflow Engine',
                        detail: 'Coordinates all 5 domain agents inside atomic SQLite transactions with idempotency keys and human-in-the-loop governance.',
                        tab: 'approvals',
                    },
                ].map((card) => {
                  const latestCardLog = (state.agent_log || []).find((l) => l.agent_name === card.name);
                  return (<div key={card.name} onClick={() => redirectToAgent(card.tab, card.name, latestCardLog)} className="nexus-glass-card rounded-2xl p-4 flex flex-col justify-between cursor-pointer hover:border-indigo-300 transition-colors">
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="font-display text-sm font-bold text-[#091138]">{card.name}</span>
                              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                Active
                              </span>
                            </div>
                            <div className="text-[11px] font-bold text-[#5b46f6] mt-0.5">{card.role}</div>
                            <p className="mt-2 text-xs text-slate-600 leading-relaxed">{card.detail}</p>
                            {latestCardLog && (<div className="mt-2 rounded-lg bg-indigo-50/75 border border-indigo-100 px-2.5 py-1.5 text-[11px] text-[#312e81]">
                                <span className="font-bold">Latest ({latestCardLog.order_id || latestCardLog.action}): </span>
                                {latestCardLog.message}
                              </div>)}
                          </div>
                          <button type="button" onClick={(e) => { e.stopPropagation(); redirectToAgent(card.tab, card.name, latestCardLog); }} className="mt-3 text-left text-xs font-bold text-[#4f46e5] hover:underline cursor-pointer">
                            Open {card.tab.charAt(0).toUpperCase() + card.tab.slice(1)} Console &rarr;
                          </button>
                        </div>);
                })}
                    </div>
                  </div>

                  {/* Structured Activity Log Table */}
                  <div className="nexus-glass-card rounded-2xl p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                      <div>
                        <h2 className="font-display text-base font-bold text-[#091138]">
                          Structured Agent Activity Log ({filteredAgentLogs.length} events)
                        </h2>
                        <p className="text-xs text-slate-500">
                          Every decision records Agent, Order ID, Action, Status, Input JSON, Output JSON, Error Details &amp; Timestamp
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {distinctAgents.map((ag) => (<button key={ag} type="button" onClick={() => setAgentFilter(ag)} className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${agentFilter === ag
                        ? 'bg-[#5b46f6] text-white'
                        : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'}`}>
                            {ag}
                          </button>))}
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-indigo-100 text-[11px] uppercase tracking-wider text-slate-500">
                            <th className="py-2.5 pr-3">Time</th>
                            <th className="py-2.5 pr-3">Agent</th>
                            <th className="py-2.5 pr-3">Order</th>
                            <th className="py-2.5 pr-3">Action</th>
                            <th className="py-2.5 pr-3">Status</th>
                            <th className="py-2.5 pr-3">Message &amp; Telemetry</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-indigo-50">
                          {filteredAgentLogs.map((log) => (<tr key={log.id} onClick={() => redirectToAgent(AGENT_TAB_MAP[log.agent_name] || 'agents', log.agent_name, log)} title="Click to inspect this agent and its reasoning" className="hover:bg-indigo-50/70 align-top cursor-pointer transition-colors">
                              <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                                {log.created_at}
                              </td>
                              <td className="py-2.5 pr-3 font-bold text-[#4f46e5] whitespace-nowrap">
                                {log.agent_name}
                              </td>
                              <td className="py-2.5 pr-3 font-mono font-semibold text-slate-700 whitespace-nowrap">
                                {log.order_id || '—'}
                              </td>
                              <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600">
                                {log.action}
                              </td>
                              <td className="py-2.5 pr-3">
                                <span className={`inline-block rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${statusBadgeClass(log.level || log.status)}`}>
                                  {log.status}
                                </span>
                              </td>
                              <td className="py-2.5 text-slate-700 max-w-xl">
                                <div className="font-medium">{log.message}</div>
                                {(log.input_json || log.output_json || log.error_details) && (<div className="mt-1 flex flex-wrap gap-2 font-mono text-[10px] text-slate-500">
                                    {log.input_json && log.input_json !== '{}' && (<span className="rounded bg-slate-100 px-1.5 py-0.5 truncate max-w-xs">
                                        IN: {log.input_json}
                                      </span>)}
                                    {log.output_json && log.output_json !== '{}' && (<span className="rounded bg-indigo-50 px-1.5 py-0.5 text-indigo-700 truncate max-w-xs">
                                        OUT: {log.output_json}
                                      </span>)}
                                    {log.error_details && (<span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-700">
                                        ERR: {log.error_details}
                                      </span>)}
                                  </div>)}
                              </td>
                            </tr>))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>)}

              {/* ============================================================
                3. CUSTOMER ORDERS & 7-STAGE WORKFLOW TAB
               ============================================================ */}
              {activeTab === 'orders' && (<div className="space-y-5">
                  {/* Place New Order Form */}
                  <div className="nexus-glass-card rounded-2xl p-5">
                    <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
                      <div>
                        <h2 className="font-display text-base font-bold text-[#091138] flex items-center gap-2">
                          <Plus className="h-4 w-4 text-[#7c3aed]"/>
                          Place New Customer Order (Triggers Full Multi-Agent Workflow)
                        </h2>
                        <p className="text-xs text-slate-500">
                          Validates fields, generates Order ID, reserves BOM stock, scores vendors, schedules transport &amp; routes approvals in SQLite.
                        </p>
                      </div>
                    </div>

                    <form onSubmit={handleOrderSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3.5 items-end">
                      <div className="lg:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Product Catalog (5 Industrial SKUs)
                        </label>
                        <select value={productId} onChange={(e) => setProductId(e.target.value)} className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm font-medium text-[#091138] focus:border-[#6366f1] focus:outline-none focus:ring-2 focus:ring-indigo-500/20">
                          {state.products.map((p) => (<option key={p.id} value={p.id}>
                              {p.id} – {p.name} ({formatINR(p.unit_price)})
                            </option>))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Quantity (1–10,000)
                        </label>
                        <input type="number" min={1} max={10000} required value={qty} onChange={(e) => setQty(e.target.value)} className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm font-mono font-semibold text-[#091138] focus:border-[#6366f1] focus:outline-none"/>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Delivery Deadline
                        </label>
                        <input type="date" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm font-mono text-[#091138] focus:border-[#6366f1] focus:outline-none"/>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Delivery Place
                        </label>
                        <input type="text" required placeholder="e.g. Chennai" value={deliveryPlace} onChange={(e) => setDeliveryPlace(e.target.value)} className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm text-[#091138] focus:border-[#6366f1] focus:outline-none"/>
                      </div>

                      <div>
                        <button type="submit" disabled={busyAction === 'create_order'} className="nexus-purple-btn w-full rounded-xl py-2.5 px-4 text-sm font-bold text-white disabled:opacity-50 cursor-pointer">
                          {busyAction === 'create_order' ? 'Orchestrating...' : 'Place Order'}
                        </button>
                      </div>

                      <div className="lg:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Customer Organization
                        </label>
                        <input type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-[#091138] focus:border-[#6366f1] focus:outline-none"/>
                      </div>
                    </form>

                    {orderError && (<div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
                        {orderError}
                      </div>)}

                    <DeliveryMapPicker deliveryPlace={deliveryPlace} selectedLocation={selectedLocation} factoryHub={state.geo?.factory_hub} vendors={state.geo?.vendors} onLocationChange={(loc) => {
                    setSelectedLocation(loc);
                    setDeliveryPlace(loc.name);
                    setOrderError('');
                }} onError={(msg) => pushToast(msg, 'error')}/>
                  </div>

                  {/* Live Order Cards with 7-Stage Stepper & Controls */}
                  <div className="space-y-4">
                    {state.orders.map((o) => (<div key={o.id} className="nexus-glass-card rounded-2xl p-5 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm font-extrabold text-[#5b46f6]">
                                {o.id}
                              </span>
                              <span className="font-display text-base font-bold text-[#091138]">
                                {o.product_name} ({o.product_id})
                              </span>
                              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusBadgeClass(o.status)}`}>
                                {o.status.replace('_', ' ').toUpperCase()}
                              </span>
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-3.5 text-xs text-slate-600">
                              <span>Customer: <strong className="text-[#091138]">{o.customer_name}</strong></span>
                              <span>Qty: <strong className="font-mono text-[#091138]">{o.qty}</strong></span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5 text-[#7c3aed]"/>
                                <strong className="text-[#091138]">{o.delivery_place}</strong>
                              </span>
                              <span>Deadline: <strong className="font-mono text-[#091138]">{o.due_date}</strong></span>
                              <span>Expected Finish: <strong className="font-mono text-indigo-700">{o.expected_completion_date || 'Pending'}</strong></span>
                              <span>
                                Slack:{' '}
                                <strong className={`font-mono ${o.slack_days < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                                  {o.slack_days >= 0 ? `+${o.slack_days}d` : `${o.slack_days}d`}
                                </strong>
                              </span>
                              <span>Value: <strong className="font-mono text-emerald-700">{formatINR(o.total_value)}</strong></span>
                            </div>
                          </div>

                          {/* Stage Transition Actions */}
                          <div className="flex flex-wrap items-center gap-2">
                            {o.status === 'pending_approval' && (<div className="flex flex-wrap items-center gap-2">
                                <button type="button" onClick={() => setActiveTab('approvals')} className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 cursor-pointer">
                                  Review Approval &rarr;
                                </button>
                                <span className="text-[11px] font-semibold text-amber-700">
                                  Stages 5&ndash;7 unlock after approval
                                </span>
                              </div>)}
                            {(o.status === 'in_transit' ||
                        o.status === 'at_risk' ||
                        o.status === 'procurement_approved') && (<button type="button" onClick={() => void handleAdvanceOrder(o.id, 'receive_materials')} disabled={busyAction === `advance_${o.id}`} className="nexus-purple-btn rounded-xl px-3.5 py-2 text-xs font-bold text-white cursor-pointer">
                                Mark Materials Arrived &amp; Start Production
                              </button>)}
                            {o.status === 'in_production' && (<button type="button" onClick={() => void handleAdvanceOrder(o.id, 'complete_production')} disabled={busyAction === `advance_${o.id}`} className="rounded-xl bg-violet-600 hover:bg-violet-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm cursor-pointer">
                                Complete Production (100%)
                              </button>)}
                            {o.status === 'production_completed' && (<button type="button" onClick={() => void handleAdvanceOrder(o.id, 'quality_check')} disabled={busyAction === `advance_${o.id}`} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm cursor-pointer">
                                Pass Quality Check
                              </button>)}
                            {(o.status === 'quality_checked' || o.status === 'production_completed') && (<button type="button" onClick={() => void handleAdvanceOrder(o.id, 'dispatch_order')} disabled={busyAction === `advance_${o.id}`} className="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm cursor-pointer">
                                Create Final Dispatch
                              </button>)}
                            {o.status === 'dispatched' && (<button type="button" onClick={() => void handleAdvanceOrder(o.id, 'confirm_delivery')} disabled={busyAction === `advance_${o.id}`} className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm cursor-pointer">
                                Confirm Customer Delivery &rarr; Complete
                              </button>)}
                          </div>
                        </div>

                        {/* 7-Stage Pipeline Progress Bar */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                          {SEVEN_STAGES.map((stage, idx) => {
                        const stageNum = idx + 1;
                        const done = o.stage_index > stageNum || o.status === 'completed';
                        const current = o.stage_index === stageNum && o.status !== 'completed';
                        return (<div key={stage} className={`rounded-xl border px-2.5 py-2 text-[11px] font-bold transition-colors ${done
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                : current
                                    ? 'bg-gradient-to-r from-[#7c3aed] to-[#4f46e5] border-indigo-400 text-white shadow-sm'
                                    : 'bg-slate-50/80 border-slate-200/80 text-slate-400'}`}>
                                {stage}
                              </div>);
                    })}
                        </div>

                        {/* Production & Dispatch Telemetry Row */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          <div className="rounded-xl border border-indigo-100 bg-white/85 p-3 flex items-center gap-3.5">
                            <CircularGauge percent={o.production_progress} color={o.production_progress >= 100 ? '#10b981' : '#6366f1'} label="Prod"/>
                            <div className="flex-1 min-w-0">
                              <div className="font-bold text-[#091138]">
                                Manufacturing Schedule ({o.production_days}d cycle)
                              </div>
                              <div className="mt-1 text-slate-600">
                                Start: <span className="font-mono font-semibold">{o.production_start_date || 'Awaiting Materials'}</span> &middot; Finish:{' '}
                                <span className="font-mono font-semibold">{o.expected_completion_date || 'TBD'}</span>
                              </div>
                              <div className="mt-1 text-[11px] text-slate-500">
                                Linked POs: <strong>{o.po_count}</strong> &middot; Inbound Shipments: <strong>{o.shipment_count}</strong>
                              </div>
                            </div>
                          </div>

                          <div className="rounded-xl border border-indigo-100 bg-white/85 p-3 flex flex-col justify-center">
                            <div className="font-bold text-[#091138] flex items-center gap-1.5">
                              <Truck className="h-3.5 w-3.5 text-[#5b46f6]"/>
                              Finished-Goods Dispatch Manifest
                            </div>
                            {o.dispatch ? (<div className="mt-1 space-y-0.5 text-slate-600">
                                <div>
                                  <span className="font-mono font-bold text-[#5b46f6]">{o.dispatch.id}</span> &middot; {o.dispatch.vehicle_type} ({o.dispatch.carrier})
                                </div>
                                <div>
                                  To: <strong>{o.dispatch.delivery_place}</strong> &middot; Customer ETA: <strong className="font-mono">{o.dispatch.customer_eta}</strong> &middot;{' '}
                                  <span className="font-bold text-emerald-700">{o.dispatch.status}</span>
                                </div>
                              </div>) : (<div className="mt-1 text-slate-500">
                                Dispatch vehicle will be assigned automatically after production &amp; QA completion.
                              </div>)}
                          </div>
                        </div>
                      </div>))}
                  </div>
                </div>)}

              {/* ============================================================
                4. INVENTORY MANAGEMENT TAB (Matches inventory.png!)
               ============================================================ */}
              {activeTab === 'inventory' && (<div className="space-y-5">
                  {/* Banner matching user's inventory.png */}
                  <div className="relative overflow-hidden rounded-[26px] border border-white/90 bg-gradient-to-r from-[#eef2ff] via-[#e4e8ff] to-[#c7d2fe] p-5 sm:p-6 shadow-[0_14px_38px_rgba(79,70,229,0.12)]">
                    <img src="/assets/hero-hq-scene.png" alt="Warehouse logistics banner" className="pointer-events-none absolute inset-y-0 right-0 h-full w-full sm:w-[68%] object-cover object-center opacity-55"/>
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#eef2ff] via-[#eef2ff]/90 to-[#312e81]/30"/>
                    <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7c3aed] to-[#2563eb] text-white shadow-lg">
                          <Boxes className="h-6 w-6"/>
                        </div>
                        <div>
                          <h1 className="font-display text-2xl font-extrabold text-[#091138]">
                            Inventory Management
                          </h1>
                          <p className="text-xs sm:text-sm font-medium text-[#36416c]">
                            Track raw material stock, BOM reservations, safety buffers, and automated shortage alerts.
                          </p>
                        </div>
                      </div>
                      <div className="nexus-cta-dark-card rounded-2xl px-5 py-3 text-white border border-indigo-300/30">
                        <div className="font-display text-sm font-bold italic">
                          Smart Stock.
                          <br />
                          Smooth Operations.
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 4 Inventory KPI Sparkline Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className="nexus-glass-card rounded-2xl p-4 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold text-slate-500">Total Stock Units</div>
                        <div className="mt-1 font-display text-2xl font-extrabold text-[#091138] tabular-nums">
                          {totalStockUnits.toLocaleString('en-IN')}
                        </div>
                        <div className="text-[11px] font-bold text-emerald-600">{state.inventory.length} Active SKUs</div>
                      </div>
                      <MiniSparkline color="#4f46e5" points={[420, 480, 460, 510, 540, 560, totalStockUnits]}/>
                    </div>
                    <div className="nexus-glass-card rounded-2xl p-4 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold text-slate-500">Low / Shortage Items</div>
                        <div className="mt-1 font-display text-2xl font-extrabold text-rose-600 tabular-nums">
                          {lowStockCount + outOfStockCount}
                        </div>
                        <div className="text-[11px] font-bold text-rose-600">Auto-routed to Procurement</div>
                      </div>
                      <MiniSparkline color="#e11d48" points={[1, 2, 1, 3, 2, 3, Math.max(lowStockCount + outOfStockCount, 1)]}/>
                    </div>
                    <div className="nexus-glass-card rounded-2xl p-4 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold text-slate-500">In-Stock Valuation</div>
                        <div className="mt-1 font-display text-2xl font-extrabold text-[#091138] tabular-nums">
                          {formatINR(totalStockValue)}
                        </div>
                        <div className="text-[11px] font-bold text-emerald-600">Live warehouse balance</div>
                      </div>
                      <MiniSparkline color="#10b981" points={[40, 45, 44, 52, 58, 61, 66]}/>
                    </div>
                    <div className="nexus-glass-card rounded-2xl p-4 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold text-slate-500">Active Warehouses</div>
                        <div className="mt-1 font-display text-2xl font-extrabold text-[#091138]">3</div>
                        <div className="text-[11px] font-bold text-indigo-600">Coimbatore &middot; Chennai &middot; Pune</div>
                      </div>
                      <MiniSparkline color="#7c3aed" points={[88, 90, 92, 91, 94, 95, warehouseHealthPct]}/>
                    </div>
                  </div>

                  {/* Multi-Agent Order Verification & Click-to-Inspect Strip */}
                  {state.orders.length > 0 && (() => {
                    const latestOrd = state.orders[0];
                    const orderLogs = (state.agent_log || []).filter((l) => l.order_id === latestOrd.id);
                    const verifyAgents = [
                      { step: 1, name: 'Inventory Agent', tab: 'inventory' },
                      { step: 2, name: 'Procurement Agent', tab: 'procurement' },
                      { step: 3, name: 'Transport Agent', tab: 'transport' },
                      { step: 4, name: 'Finance Agent', tab: 'finance' },
                      { step: 5, name: 'Operations Agent', tab: 'operations' },
                      { step: 6, name: 'Orchestrator Agent', tab: 'approvals' },
                    ];
                    const isAwaitingApproval = latestOrd.status === 'pending_approval';
                    return (
                      <div className="nexus-glass-card rounded-2xl p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-bold text-[#091138]">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600"/>
                            <span>Order {latestOrd.id} ({latestOrd.product_name} &times; {latestOrd.qty}) &mdash; 6-Agent Inventory &amp; Pipeline Verification</span>
                            {isAwaitingApproval && (<span className="rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                Paused at Stage 4: Awaiting Human Approval
                              </span>)}
                          </div>
                          <span className="text-[11px] font-semibold text-indigo-600">
                            Click any agent step to redirect &amp; view its reason
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
                          {verifyAgents.map((va) => {
                            const matched = orderLogs.find((l) => l.agent_name === va.name) || (state.agent_log || []).find((l) => l.agent_name === va.name);
                            const gatedByApproval = isAwaitingApproval && (va.name === 'Transport Agent' || va.name === 'Operations Agent' || va.name === 'Orchestrator Agent');
                            return (
                              <button key={va.name} type="button" onClick={() => redirectToAgent(va.tab, va.name, matched)} className={`rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${gatedByApproval ? 'border-amber-200 bg-amber-50/70 hover:bg-indigo-50 hover:border-indigo-300' : 'border-emerald-200/90 bg-emerald-50/70 hover:bg-indigo-50 hover:border-indigo-300'}`}>
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[11px] font-bold text-[#091138] truncate">{va.step}. {va.name.replace(' Agent', '')}</span>
                                  <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold text-white ${gatedByApproval ? 'bg-amber-600' : 'bg-emerald-600'}`}>
                                    {gatedByApproval ? 'Pending' : 'Verified'}
                                  </span>
                                </div>
                                <div className="mt-1 text-[10.5px] text-slate-600 truncate">
                                  {matched ? matched.message : 'Synchronized'}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Donut Chart + Live Shortage Alerts */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    <div className="lg:col-span-6 nexus-glass-card rounded-2xl p-5">
                      <h2 className="font-display text-sm font-bold text-[#091138] mb-4">
                        Inventory Health Breakdown
                      </h2>
                      <DonutRingChart centerValue={state.inventory.length} centerLabel="Materials" segments={[
                    { label: 'In Stock', value: inStockCount, color: '#10b981' },
                    { label: 'Low / Below Safety', value: lowStockCount, color: '#f59e0b' },
                    { label: 'Out of Stock', value: outOfStockCount, color: '#ef4444' },
                ]}/>
                    </div>

                    <div className="lg:col-span-6 nexus-glass-card rounded-2xl p-5">
                      <div className="flex items-center justify-between mb-3">
                        <h2 className="font-display text-sm font-bold text-[#091138] flex items-center gap-1.5">
                          <AlertTriangle className="h-4 w-4 text-rose-500"/>
                          Inventory Alerts
                        </h2>
                        <button type="button" onClick={() => setActiveTab('procurement')} className="text-xs font-bold text-[#4f46e5] hover:underline cursor-pointer">
                          Procurement POs &rarr;
                        </button>
                      </div>
                      <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                        {state.inventory
                    .filter((m) => m.stock_status !== 'In Stock' || m.shortage_qty > 0)
                    .map((m) => (<div key={m.code} className="flex items-center justify-between gap-3 rounded-xl border border-rose-200/80 bg-rose-50/60 px-3.5 py-2.5">
                              <div>
                                <div className="text-xs font-bold text-[#091138]">
                                  {m.name} ({m.code})
                                </div>
                                <div className="text-[11px] text-slate-600">
                                  Available: <strong>{m.available}</strong> &middot; Safety Stock: <strong>{m.safety_stock}</strong>
                                  {m.shortage_qty > 0 ? ` · Shortage: ${m.shortage_qty}` : ''}
                                </div>
                              </div>
                              <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${statusBadgeClass(m.stock_status)}`}>
                                {m.stock_status}
                              </span>
                            </div>))}
                        {state.inventory.every((m) => m.stock_status === 'In Stock' && m.shortage_qty === 0) && (<div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-700">
                            All 8 raw materials are comfortably above safety stock thresholds.
                          </div>)}
                      </div>
                    </div>
                  </div>

                  {/* Full 10-Column Inventory & BOM Table */}
                  <div className="nexus-glass-card rounded-2xl p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                      <div>
                        <h2 className="font-display text-base font-bold text-[#091138]">
                          Raw Materials &amp; BOM Availability Matrix
                        </h2>
                        <p className="text-xs text-slate-500">
                          Formula: Available = On Hand &minus; Reserved (unique order_reservations prevent double allocation)
                        </p>
                      </div>
                      <input type="text" value={inventorySearch} onChange={(e) => setInventorySearch(e.target.value)} placeholder="Filter materials..." className="rounded-full border border-indigo-200 bg-white px-4 py-1.5 text-xs text-[#091138] focus:border-[#6366f1] focus:outline-none"/>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-indigo-100 text-[11px] uppercase tracking-wider text-slate-500">
                            <th className="py-2.5 pr-3">Code</th>
                            <th className="py-2.5 pr-3">Material</th>
                            <th className="py-2.5 pr-3 text-right">On Hand</th>
                            <th className="py-2.5 pr-3 text-right">Reserved</th>
                            <th className="py-2.5 pr-3 text-right">Available</th>
                            <th className="py-2.5 pr-3 text-right">Safety Stock</th>
                            <th className="py-2.5 pr-3 text-right">Required</th>
                            <th className="py-2.5 pr-3 text-right">Shortage</th>
                            <th className="py-2.5 pr-3 text-right">Unit Cost</th>
                            <th className="py-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-indigo-50">
                          {filteredInventory.map((m) => (<tr key={m.code} className="hover:bg-indigo-50/40">
                              <td className="py-3 pr-3 font-mono font-bold text-[#5b46f6]">{m.code}</td>
                              <td className="py-3 pr-3 font-semibold text-[#091138]">
                                {m.name} <span className="text-[11px] font-normal text-slate-400">({m.unit})</span>
                              </td>
                              <td className="py-3 pr-3 text-right font-mono">{m.on_hand}</td>
                              <td className="py-3 pr-3 text-right font-mono text-amber-700">{m.reserved}</td>
                              <td className="py-3 pr-3 text-right font-mono font-bold text-[#091138]">{m.available}</td>
                              <td className="py-3 pr-3 text-right font-mono text-slate-500">{m.safety_stock}</td>
                              <td className="py-3 pr-3 text-right font-mono text-indigo-700">{m.required_qty}</td>
                              <td className="py-3 pr-3 text-right font-mono font-bold text-rose-600">
                                {m.shortage_qty > 0 ? m.shortage_qty : '0'}
                              </td>
                              <td className="py-3 pr-3 text-right font-mono">{formatINR(m.unit_cost)}</td>
                              <td className="py-3">
                                <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${statusBadgeClass(m.stock_status)}`}>
                                  {m.stock_status}
                                </span>
                              </td>
                            </tr>))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Inventory Stock Update Form */}
                  <div className="nexus-glass-card rounded-2xl p-5">
                      <h3 className="font-display text-sm font-bold text-[#091138] mb-1">
                        Update Raw Material Stock (Audited in MongoDB)
                      </h3>
                      <p className="text-xs text-slate-500 mb-3">
                        Record stock receipts or cycle-count adjustments directly into inventory.
                      </p>
                      <form onSubmit={handleAdjustStock} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Material</label>
                          <select value={adjMaterial} onChange={(e) => setAdjMaterial(e.target.value)} className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-[#091138]">
                            {state.inventory.map((m) => (<option key={m.code} value={m.code}>
                                {m.code} – {m.name}
                              </option>))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Delta Qty (+/-)</label>
                          <input type="number" value={adjDelta} onChange={(e) => setAdjDelta(e.target.value)} className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-mono text-[#091138]"/>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Audit Reason</label>
                          <input type="text" value={adjReason} onChange={(e) => setAdjReason(e.target.value)} className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"/>
                        </div>
                        <button type="submit" disabled={busyAction === 'adj_stock'} className="nexus-purple-btn rounded-xl py-2 px-4 text-xs font-bold text-white cursor-pointer">
                          Apply Stock Update
                        </button>
                      </form>
                    </div>
                </div>)}

              {/* ============================================================
                5. PROCUREMENT & VENDOR SCORING TAB
               ============================================================ */}
              {activeTab === 'procurement' && (<div className="space-y-5">
                  <div className="nexus-glass-card rounded-2xl p-5">
                      <h2 className="font-display text-sm font-bold text-[#091138] mb-1">
                        Create New Purchase Request (Tracked in Approvals &amp; Activity Log)
                      </h2>
                      <form onSubmit={handleCreateProcurementReq} className="mt-3 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Material</label>
                          <input type="text" value={procMat} onChange={(e) => setProcMat(e.target.value)} placeholder="MAT-STEEL" className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"/>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor ID</label>
                          <input type="text" value={procVendor} onChange={(e) => setProcVendor(e.target.value)} placeholder="VND-C" className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"/>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Qty</label>
                          <input type="number" min={1} value={procQty} onChange={(e) => setProcQty(e.target.value)} className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-mono text-[#091138]"/>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Est. Amount (₹)</label>
                          <input type="number" min={1} value={procAmount} onChange={(e) => setProcAmount(e.target.value)} className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-mono text-[#091138]"/>
                        </div>
                        <button type="submit" disabled={busyAction === 'proc_req'} className="nexus-purple-btn rounded-xl py-2 px-4 text-xs font-bold text-white cursor-pointer">
                          Submit PR
                        </button>
                      </form>
                    </div>

                  <div className="nexus-glass-card rounded-2xl p-5">
                    <h2 className="font-display text-base font-bold text-[#091138] mb-1">
                      Purchase Orders &amp; Transparent AI Trade-Off Reasoning
                    </h2>
                    <p className="text-xs text-slate-500 mb-4">
                      Every shortage automatically evaluates vendor price, MOQ, lead days, reliability, and deadline feasibility.
                    </p>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-indigo-100 text-[11px] uppercase tracking-wider text-slate-500">
                            <th className="py-2.5 pr-3">PO ID</th>
                            <th className="py-2.5 pr-3">Order</th>
                            <th className="py-2.5 pr-3">Material</th>
                            <th className="py-2.5 pr-3">Supplier</th>
                            <th className="py-2.5 pr-3 text-right">Qty</th>
                            <th className="py-2.5 pr-3 text-right">Total Cost</th>
                            <th className="py-2.5 pr-3">Lead</th>
                            <th className="py-2.5 pr-3">Status</th>
                            <th className="py-2.5">Selection Reasoning</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-indigo-50">
                          {state.purchase_orders.map((po) => (<tr key={po.id} className="hover:bg-indigo-50/40 align-top">
                              <td className="py-3 pr-3 font-mono font-bold text-[#5b46f6] whitespace-nowrap">
                                {po.id}
                                {po.is_replacement === 1 && (<span className="ml-1.5 rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700">
                                    BACKUP
                                  </span>)}
                              </td>
                              <td className="py-3 pr-3 font-mono font-semibold text-slate-700">{po.order_id}</td>
                              <td className="py-3 pr-3 font-semibold text-[#091138]">{po.material_name}</td>
                              <td className="py-3 pr-3 text-slate-700">{po.vendor_name}</td>
                              <td className="py-3 pr-3 text-right font-mono">{po.qty}</td>
                              <td className="py-3 pr-3 text-right font-mono font-bold text-emerald-700">
                                {formatINR(po.total_cost)}
                              </td>
                              <td className="py-3 pr-3 font-mono">{po.lead_days}d</td>
                              <td className="py-3 pr-3">
                                <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${statusBadgeClass(po.status)}`}>
                                  {po.status}
                                </span>
                              </td>
                              <td className="py-3 text-slate-600 max-w-md leading-snug">
                                {po.selection_reason}
                              </td>
                            </tr>))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Weighted Supplier Comparison Matrix */}
                  <div className="nexus-glass-card rounded-2xl p-5">
                    <h2 className="font-display text-base font-bold text-[#091138] mb-3">
                      Weighted Supplier Scoring Matrix
                    </h2>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-indigo-100 text-[11px] uppercase tracking-wider text-slate-500">
                            <th className="py-2.5 pr-3">Material</th>
                            <th className="py-2.5 pr-3">Vendor</th>
                            <th className="py-2.5 pr-3">City / Dist</th>
                            <th className="py-2.5 pr-3 text-right">Unit Price</th>
                            <th className="py-2.5 pr-3 text-right">Lead Days</th>
                            <th className="py-2.5 pr-3 text-right">MOQ</th>
                            <th className="py-2.5 pr-3 text-right">Reliability</th>
                            <th className="py-2.5 pr-3 text-right">Weighted Score</th>
                            <th className="py-2.5">Pick</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-indigo-50">
                          {state.quotes.map((q) => (<tr key={q.id} className="hover:bg-indigo-50/40">
                              <td className="py-2.5 pr-3 font-semibold text-[#091138]">{q.material_name}</td>
                              <td className="py-2.5 pr-3 font-medium text-slate-700">{q.vendor_name}</td>
                              <td className="py-2.5 pr-3 text-slate-500">
                                {q.city} ({q.distance_km} km)
                              </td>
                              <td className="py-2.5 pr-3 text-right font-mono">{formatINR(q.unit_price)}</td>
                              <td className="py-2.5 pr-3 text-right font-mono">{q.lead_days}d</td>
                              <td className="py-2.5 pr-3 text-right font-mono">{q.moq}</td>
                              <td className="py-2.5 pr-3 text-right font-mono text-emerald-700">
                                {Math.round(q.reliability * 100)}%
                              </td>
                              <td className="py-2.5 pr-3 text-right font-mono font-bold text-[#5b46f6]">
                                {q.weighted_score.toFixed(1)}
                              </td>
                              <td className="py-2.5">
                                {q.is_recommended ? (<span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-700">
                                    Recommended
                                  </span>) : (<span className="text-slate-400">Backup</span>)}
                              </td>
                            </tr>))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>)}

              {/* ============================================================
                6. TRANSPORT, FLEET & DELAY CASCADE TAB
               ============================================================ */}
              {activeTab === 'transport' && (<div className="space-y-5">
                  <div className="nexus-glass-card rounded-2xl p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                      <div>
                        <h2 className="font-display text-base font-bold text-[#091138]">
                          Vendor-Grouped Shipments &amp; Delay Cascade Simulator
                        </h2>
                        <p className="text-xs text-slate-500">
                          Update live transit status or simulate supplier delays to trigger backup vendor re-sourcing approvals.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {state.shipments.map((s) => (<div key={s.id} className="rounded-2xl border border-indigo-100 bg-white/90 p-4 flex flex-wrap items-center justify-between gap-4">
                          <div className="space-y-1 min-w-[260px]">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm font-extrabold text-[#5b46f6]">
                                {s.id}
                              </span>
                              <span className="font-bold text-sm text-[#091138]">
                                {s.vendor_name}
                              </span>
                              <span className="font-mono text-xs text-slate-500">
                                Order {s.order_id}
                              </span>
                              <span className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${statusBadgeClass(s.status)}`}>
                                {s.status}
                              </span>
                              {s.delay_days > 0 && (<span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10.5px] font-bold text-rose-700">
                                  +{s.delay_days}d Delayed
                                </span>)}
                              {s.is_replacement === 1 && (<span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10.5px] font-bold text-violet-700">
                                  REPLACEMENT
                                </span>)}
                            </div>
                            <div className="text-xs text-slate-600">
                              Cargo: <strong>{s.materials_summary}</strong>
                            </div>
                            <div className="flex flex-wrap gap-3 text-[11.5px] text-slate-500">
                              <span>Vehicle: <strong className="text-[#091138]">{s.vehicle_type}</strong> ({s.trips_count} trip{s.trips_count > 1 ? 's' : ''})</span>
                              <span>Weight: <strong className="font-mono text-[#091138]">{Math.round(s.total_weight_kg)} kg</strong></span>
                              <span>Distance: <strong className="font-mono text-[#091138]">{s.distance_km} km</strong></span>
                              <span>Freight: <strong className="font-mono text-emerald-700">{formatINR(s.freight_cost)}</strong></span>
                              <span>ETA: <strong className="font-mono text-indigo-700">{s.eta_date}</strong> (Due {s.order_due_date})</span>
                            </div>
                          </div>

                          {/* Live Controls: Status Dropdown + Delay Simulator */}
                          {s.status !== 'Cancelled' && (<div className="flex flex-wrap items-center gap-2">
                              <select value={s.status} disabled={busyAction === `ship_status_${s.id}`} onChange={(e) => void handleShipmentStatus(s.id, e.target.value)} className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-bold text-[#091138] focus:border-[#6366f1] focus:outline-none cursor-pointer">
                                {SHIPMENT_STATUSES.map((st) => (<option key={st} value={st}>
                                    {st}
                                  </option>))}
                              </select>

                              {s.status !== 'Arrived' && (<>
                                  <button type="button" disabled={busyAction === `delay_${s.id}`} onClick={() => void handleSimulateDelay(s.id, 4)} className="rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 cursor-pointer">
                                    +4d Delay
                                  </button>
                                  <button type="button" disabled={busyAction === `delay_${s.id}`} onClick={() => void handleSimulateDelay(s.id, 7)} className="rounded-xl border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer">
                                    +7d Cascade
                                  </button>
                                  <div className="flex items-center gap-1">
                                    <input type="number" min={1} max={30} placeholder="Days" value={customDelayDays[s.id] || ''} onChange={(e) => setCustomDelayDays((prev) => ({
                                ...prev,
                                [s.id]: e.target.value,
                            }))} className="w-16 rounded-lg border border-indigo-200 bg-white px-2 py-1 text-xs font-mono text-[#091138]"/>
                                    <button type="button" disabled={busyAction === `delay_${s.id}`} onClick={() => {
                                const d = Number(customDelayDays[s.id] || 5);
                                if (d >= 1)
                                    void handleSimulateDelay(s.id, d);
                            }} className="rounded-lg bg-[#5b46f6] px-2.5 py-1 text-xs font-bold text-white cursor-pointer">
                                      Go
                                    </button>
                                  </div>
                                </>)}
                            </div>)}
                        </div>))}
                    </div>
                  </div>

                  {/* Material Arrival Receipts Log */}
                  <div className="nexus-glass-card rounded-2xl p-5">
                    <h2 className="font-display text-base font-bold text-[#091138] mb-3">
                      Material Arrival Receipts ({state.material_receipts.length})
                    </h2>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-indigo-100 text-[11px] uppercase tracking-wider text-slate-500">
                            <th className="py-2 pr-3">Receipt ID</th>
                            <th className="py-2 pr-3">Shipment</th>
                            <th className="py-2 pr-3">Order</th>
                            <th className="py-2 pr-3">PO</th>
                            <th className="py-2 pr-3">Material</th>
                            <th className="py-2 pr-3 text-right">Qty Received</th>
                            <th className="py-2">Received At</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-indigo-50">
                          {state.material_receipts.map((r) => (<tr key={r.id}>
                              <td className="py-2.5 pr-3 font-mono font-bold text-emerald-700">{r.id}</td>
                              <td className="py-2.5 pr-3 font-mono">{r.shipment_id}</td>
                              <td className="py-2.5 pr-3 font-mono">{r.order_id}</td>
                              <td className="py-2.5 pr-3 font-mono">{r.po_id}</td>
                              <td className="py-2.5 pr-3 font-semibold text-[#091138]">{r.material_name}</td>
                              <td className="py-2.5 pr-3 text-right font-mono font-bold text-emerald-700">
                                +{r.qty_received}
                              </td>
                              <td className="py-2.5 font-mono text-slate-500">{r.received_at}</td>
                            </tr>))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>)}

              {/* ============================================================
                7. FINANCE & INVOICE AUDIT TAB
               ============================================================ */}
              {activeTab === 'finance' && (<div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className="nexus-glass-card rounded-2xl p-4">
                      <div className="text-xs font-semibold text-slate-500">Pending Payables</div>
                      <div className="mt-1 font-display text-2xl font-extrabold text-[#091138] font-mono">
                        {formatINR(state.finance_summary.total_pending_payables)}
                      </div>
                      <div className="text-[11px] font-semibold text-indigo-600">Unpaid / On-hold invoices</div>
                    </div>
                    <div className="nexus-glass-card rounded-2xl p-4">
                      <div className="text-xs font-semibold text-slate-500">Approved Payments</div>
                      <div className="mt-1 font-display text-2xl font-extrabold text-emerald-700 font-mono">
                        {formatINR(state.finance_summary.approved_payments)}
                      </div>
                      <div className="text-[11px] font-semibold text-emerald-600">Cleared for settlement</div>
                    </div>
                    <div className="nexus-glass-card rounded-2xl p-4">
                      <div className="text-xs font-semibold text-slate-500">Overdue (&gt;30 Days)</div>
                      <div className="mt-1 font-display text-2xl font-extrabold text-amber-600 font-mono">
                        {formatINR(state.finance_summary.overdue_payments)}
                      </div>
                      <div className="text-[11px] font-semibold text-amber-700">
                        {state.finance_summary.overdue_count} overdue invoice(s)
                      </div>
                    </div>
                    <div className="nexus-glass-card rounded-2xl p-4">
                      <div className="text-xs font-semibold text-slate-500">Detected Anomalies</div>
                      <div className="mt-1 font-display text-2xl font-extrabold text-rose-600 font-mono">
                        {state.finance_summary.total_anomalies}
                      </div>
                      <div className="text-[11px] font-semibold text-rose-600">
                        {state.finance_summary.duplicate_count} dup &middot; {state.finance_summary.overpriced_count} &gt;15% &middot; {state.finance_summary.overdue_count} &gt;30d
                      </div>
                    </div>
                  </div>

                  <div className="nexus-glass-card rounded-2xl p-5">
                    <h2 className="font-display text-base font-bold text-[#091138] mb-3">
                      Automated Invoice Audit &amp; Anomaly Detection
                    </h2>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-indigo-100 text-[11px] uppercase tracking-wider text-slate-500">
                            <th className="py-2.5 pr-3">Invoice #</th>
                            <th className="py-2.5 pr-3">PO</th>
                            <th className="py-2.5 pr-3">Vendor</th>
                            <th className="py-2.5 pr-3 text-right">Billed</th>
                            <th className="py-2.5 pr-3 text-right">Expected</th>
                            <th className="py-2.5 pr-3">Due Date</th>
                            <th className="py-2.5 pr-3">Status</th>
                            <th className="py-2.5">Audit Flag &amp; Reasoning</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-indigo-50">
                          {state.invoices.map((inv) => (<tr key={inv.id} className="hover:bg-indigo-50/40">
                              <td className="py-3 pr-3 font-mono font-bold text-[#5b46f6]">{inv.invoice_no}</td>
                              <td className="py-3 pr-3 font-mono text-slate-600">{inv.po_id || '—'}</td>
                              <td className="py-3 pr-3 font-semibold text-[#091138]">{inv.vendor_name}</td>
                              <td className="py-3 pr-3 text-right font-mono font-bold text-[#091138]">
                                {formatINR(inv.amount)}
                              </td>
                              <td className="py-3 pr-3 text-right font-mono text-slate-500">
                                {formatINR(inv.expected_amount)}
                              </td>
                              <td className="py-3 pr-3 font-mono">{inv.due_date}</td>
                              <td className="py-3 pr-3">
                                <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${statusBadgeClass(inv.status)}`}>
                                  {inv.status.replace('_', ' ')}
                                </span>
                              </td>
                              <td className="py-3 text-slate-600">
                                {inv.anomaly_type && inv.anomaly_type !== 'none' ? (<span className="font-semibold text-rose-700">
                                    [{inv.anomaly_type.toUpperCase()}] {inv.anomaly_reason}
                                  </span>) : (<span className="text-emerald-700 font-semibold">Verified Clean</span>)}
                              </td>
                            </tr>))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="nexus-glass-card rounded-2xl p-5">
                    <h3 className="font-display text-sm font-bold text-[#091138] mb-1">
                      Submit Finance Payment Request (Audited in MongoDB)
                    </h3>
                      <form onSubmit={handleCreatePaymentReq} className="mt-3 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor Name</label>
                          <input type="text" value={finVendor} onChange={(e) => setFinVendor(e.target.value)} className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"/>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice #</label>
                          <input type="text" value={finInvoice} onChange={(e) => setFinInvoice(e.target.value)} className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-mono text-[#091138]"/>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹)</label>
                          <input type="number" min={1} value={finAmount} onChange={(e) => setFinAmount(e.target.value)} className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-mono text-[#091138]"/>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Note</label>
                          <input type="text" value={finNote} onChange={(e) => setFinNote(e.target.value)} placeholder="Settlement note" className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"/>
                        </div>
                        <button type="submit" disabled={busyAction === 'fin_req'} className="nexus-purple-btn rounded-xl py-2 px-4 text-xs font-bold text-white cursor-pointer">
                          Request Payment
                        </button>
                      </form>
                    </div>
                </div>)}

              {/* ============================================================
                8. OPERATIONS & FINAL DISPATCH TAB
               ============================================================ */}
              {activeTab === 'operations' && (<div className="space-y-5">
                  <div className="nexus-glass-card rounded-2xl p-5 space-y-4">
                      <div>
                        <h2 className="font-display text-base font-bold text-[#091138]">
                          Operations Task Management (Synced to Admin Activity Log)
                        </h2>
                        <p className="text-xs text-slate-500">
                          Create, start, and complete floor tasks; every state change is audited in MongoDB.
                        </p>
                      </div>
                      <form onSubmit={handleCreateOpsTask} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Task Title</label>
                          <input type="text" required value={newTaskTitle} onChange={(e) => setNewTaskTitle(e.target.value)} placeholder="e.g. Inspect pump casing batch" className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"/>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Details</label>
                          <input type="text" value={newTaskDesc} onChange={(e) => setNewTaskDesc(e.target.value)} placeholder="Optional instructions" className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"/>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
                          <select value={newTaskPriority} onChange={(e) => setNewTaskPriority(e.target.value)} className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]">
                            <option value="low">Low</option>
                            <option value="medium">Medium</option>
                            <option value="high">High</option>
                          </select>
                        </div>
                        <button type="submit" disabled={busyAction === 'ops_task'} className="nexus-purple-btn rounded-xl py-2 px-4 text-xs font-bold text-white cursor-pointer">
                          Create Task
                        </button>
                      </form>

                      {opsTasks.length > 0 && (<div className="space-y-2">
                          {opsTasks.map((t) => (<div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-white/90 px-4 py-2.5 text-xs">
                              <div>
                                <span className="font-mono font-bold text-[#5b46f6] mr-2">{t.task_code}</span>
                                <span className="font-bold text-[#091138]">{t.title}</span>
                                <span className={`ml-2 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(t.status)}`}>
                                  {t.status.replace('_', ' ')}
                                </span>
                                {t.description && <div className="text-[11px] text-slate-500 mt-0.5">{t.description}</div>}
                              </div>
                              <div className="flex items-center gap-1.5">
                                {t.status === 'pending' && (<button type="button" onClick={() => void handleUpdateOpsTask(t.id, 'in_progress')} className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 cursor-pointer">
                                    Start
                                  </button>)}
                                {t.status !== 'completed' && (<button type="button" onClick={() => void handleUpdateOpsTask(t.id, 'completed')} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer">
                                    Mark Complete
                                  </button>)}
                              </div>
                            </div>))}
                        </div>)}
                    </div>

                  <div className="nexus-glass-card rounded-2xl p-5">
                    <h2 className="font-display text-base font-bold text-[#091138] mb-1">
                      Production Floor &amp; 7-Stage Execution Control
                    </h2>
                    <p className="text-xs text-slate-500 mb-4">
                      Production strictly requires all inbound vendor shipments to arrive first. Final Dispatch requires QA clearance.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {state.orders.map((o) => (<div key={o.id} className="rounded-2xl border border-indigo-100 bg-white/90 p-4 flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3.5 min-w-0">
                            <CircularGauge percent={o.production_progress} color={o.status === 'completed' ? '#10b981' : '#5b46f6'} label={`S${o.stage_index}/7`}/>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-extrabold text-[#5b46f6]">{o.id}</span>
                                <span className="font-bold text-sm text-[#091138] truncate">{o.product_name}</span>
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5">
                                Qty {o.qty} &middot; {o.delivery_place} &middot; Due {o.due_date}
                              </div>
                              <div className="mt-1.5">
                                <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${statusBadgeClass(o.status)}`}>
                                  {o.status.replace('_', ' ').toUpperCase()}
                                </span>
                              </div>
                            </div>
                          </div>
                          <button type="button" onClick={() => setActiveTab('orders')} className="shrink-0 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-[#4f46e5] hover:bg-indigo-100 cursor-pointer">
                            Controls &rarr;
                          </button>
                        </div>))}
                    </div>
                  </div>

                  {/* Finished Goods Dispatches */}
                  <div className="nexus-glass-card rounded-2xl p-5">
                    <h2 className="font-display text-base font-bold text-[#091138] mb-3">
                      Finished-Goods Customer Dispatches ({state.finished_dispatches.length})
                    </h2>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-indigo-100 text-[11px] uppercase tracking-wider text-slate-500">
                            <th className="py-2 pr-3">Dispatch ID</th>
                            <th className="py-2 pr-3">Order</th>
                            <th className="py-2 pr-3">Vehicle &amp; Carrier</th>
                            <th className="py-2 pr-3">Destination</th>
                            <th className="py-2 pr-3">Customer ETA</th>
                            <th className="py-2 pr-3">QA</th>
                            <th className="py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-indigo-50">
                          {state.finished_dispatches.map((d) => (<tr key={d.id}>
                              <td className="py-2.5 pr-3 font-mono font-bold text-[#5b46f6]">{d.id}</td>
                              <td className="py-2.5 pr-3 font-mono">{d.order_id}</td>
                              <td className="py-2.5 pr-3 font-semibold text-[#091138]">
                                {d.vehicle_type} ({d.carrier})
                              </td>
                              <td className="py-2.5 pr-3">{d.delivery_place}</td>
                              <td className="py-2.5 pr-3 font-mono">{d.customer_eta}</td>
                              <td className="py-2.5 pr-3">
                                <span className="text-emerald-700 font-bold">
                                  {d.quality_checked ? 'Passed' : 'Pending'}
                                </span>
                              </td>
                              <td className="py-2.5">
                                <span className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${statusBadgeClass(d.status)}`}>
                                  {d.status}
                                </span>
                              </td>
                            </tr>))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>)}

              {/* ============================================================
                9. HUMAN APPROVALS DESK TAB
               ============================================================ */}
              {activeTab === 'approvals' && (<div className="space-y-5">
                  <div className="nexus-glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-bold text-[#091138] flex items-center gap-2">
                        <ShieldAlert className="h-5 w-5 text-[#7c3aed]"/>
                        Human-in-the-Loop Governance Desk ({pendingApprovals.length} Pending)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Approve, Reject, or Swap Vendor (recalculates quote, freight &amp; risk in Python) with duplicate-decision protection.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-bold text-slate-600">Approving Manager:</label>
                      <input type="text" value={managerName} onChange={(e) => setManagerName(e.target.value)} className="rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-bold text-[#091138]"/>
                    </div>
                  </div>

                  {pendingApprovals.length === 0 ? (<div className="nexus-glass-card rounded-2xl p-8 text-center">
                      <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500"/>
                      <h3 className="mt-2 font-display text-lg font-bold text-[#091138]">
                        All Approvals Cleared
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Place a high-value order or simulate a +7d shipment delay to trigger a new human approval request.
                      </p>
                    </div>) : (<div className="space-y-4">
                      {pendingApprovals.map((ap) => (<div key={ap.id} className="nexus-glass-card rounded-2xl p-5 space-y-4 border-l-4 border-l-[#7c3aed]">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-extrabold text-[#5b46f6]">
                                  {ap.id}
                                </span>
                                <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[10.5px] font-bold text-indigo-700 uppercase">
                                  {ap.entity_type.replace('_', ' ')}
                                </span>
                                <span className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold uppercase ${statusBadgeClass(ap.risk_level)}`}>
                                  {ap.risk_level} risk
                                </span>
                                {ap.order_id && (<span className="font-mono text-xs text-slate-500">Order {ap.order_id}</span>)}
                              </div>
                              <h3 className="mt-1 font-display text-base font-bold text-[#091138]">
                                {ap.title}
                              </h3>
                              <p className="mt-1 text-xs text-slate-600 leading-relaxed max-w-3xl">
                                {ap.summary}
                              </p>
                            </div>
                            <div className="text-right">
                              <div className="text-[11px] font-semibold text-slate-500">Financial Exposure</div>
                              <div className="font-display text-xl font-extrabold font-mono text-[#091138]">
                                {formatINR(ap.amount)}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-indigo-100">
                            <input type="text" placeholder="Optional decision note for audit trail..." value={approvalNotes[ap.id] || ''} onChange={(e) => setApprovalNotes((prev) => ({ ...prev, [ap.id]: e.target.value }))} className="flex-1 min-w-[200px] rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"/>

                            {ap.alt_vendors && ap.alt_vendors.length > 0 && (<div className="flex items-center gap-1.5">
                                <select value={selectedAltVendor[ap.id] || ''} onChange={(e) => setSelectedAltVendor((prev) => ({
                                ...prev,
                                [ap.id]: e.target.value,
                            }))} className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-[#091138]">
                                  <option value="">Swap vendor...</option>
                                  {ap.alt_vendors.map((v) => (<option key={v.vendor_id} value={v.vendor_id}>
                                      {v.vendor_name} ({formatINR(v.unit_price)} · {v.lead_days}d)
                                    </option>))}
                                </select>
                                <button type="button" disabled={busyAction === `ap_${ap.id}`} onClick={() => void handleDecideApproval(ap.id, 'change_vendor')} className="rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer">
                                  Change Vendor
                                </button>
                              </div>)}

                            <button type="button" disabled={busyAction === `ap_${ap.id}`} onClick={() => void handleDecideApproval(ap.id, 'approve')} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-sm cursor-pointer">
                              <CheckCircle2 className="h-3.5 w-3.5"/>
                              Approve
                            </button>

                            <button type="button" disabled={busyAction === `ap_${ap.id}`} onClick={() => void handleDecideApproval(ap.id, 'reject')} className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 px-4 py-2 text-xs font-bold text-rose-700 cursor-pointer">
                              <XCircle className="h-3.5 w-3.5"/>
                              Reject
                            </button>
                          </div>
                        </div>))}
                    </div>)}

                  {/* Audit Trail of Decided Approvals */}
                  {decidedApprovals.length > 0 && (<div className="nexus-glass-card rounded-2xl p-5">
                      <h3 className="font-display text-sm font-bold text-[#091138] mb-3">
                        Completed Approval Audit History ({decidedApprovals.length})
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-indigo-100 text-[11px] uppercase tracking-wider text-slate-500">
                              <th className="py-2 pr-3">ID</th>
                              <th className="py-2 pr-3">Title</th>
                              <th className="py-2 pr-3 text-right">Amount</th>
                              <th className="py-2 pr-3">Decision</th>
                              <th className="py-2 pr-3">Decided By</th>
                              <th className="py-2">Note / Time</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-indigo-50">
                            {decidedApprovals.map((ap) => (<tr key={ap.id}>
                                <td className="py-2.5 pr-3 font-mono font-bold text-[#5b46f6]">{ap.id}</td>
                                <td className="py-2.5 pr-3 font-semibold text-[#091138]">{ap.title}</td>
                                <td className="py-2.5 pr-3 text-right font-mono">{formatINR(ap.amount)}</td>
                                <td className="py-2.5 pr-3">
                                  <span className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold uppercase ${statusBadgeClass(ap.status)}`}>
                                    {ap.status}
                                  </span>
                                </td>
                                <td className="py-2.5 pr-3 font-medium">{ap.decided_by || '—'}</td>
                                <td className="py-2.5 text-slate-500">
                                  {ap.decision_note || '—'} ({ap.decided_at})
                                </td>
                              </tr>))}
                          </tbody>
                        </table>
                      </div>
                    </div>)}

                  {/* MongoDB Department Approval Requests */}
                  {mongoApprovals.filter((m) => !m.sqlite_approval_id).length > 0 && (<div className="nexus-glass-card rounded-2xl p-5">
                      <h3 className="font-display text-sm font-bold text-[#091138] mb-3">
                        Department Approval Requests (MongoDB)
                      </h3>
                      <div className="space-y-2.5">
                        {mongoApprovals
                        .filter((m) => !m.sqlite_approval_id)
                        .map((m) => (<div key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-white/90 px-4 py-3 text-xs">
                              <div>
                                <span className="font-mono font-bold text-[#5b46f6] mr-2">{m.entity_id}</span>
                                <span className="font-bold text-[#091138]">{m.title}</span>
                                <span className={`ml-2 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(m.status)}`}>
                                  {m.status}
                                </span>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {m.summary} &bull; Amount: {formatINR(m.amount)}
                                </div>
                              </div>
                              {m.status === 'pending' ? (<div className="flex items-center gap-2">
                                  <button type="button" disabled={busyAction === `map_${m.id}`} onClick={() => void handleMongoApprovalDecision(m.id, 'approve')} className="rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer">
                                    Approve
                                  </button>
                                  <button type="button" disabled={busyAction === `map_${m.id}`} onClick={() => void handleMongoApprovalDecision(m.id, 'reject')} className="rounded-xl bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer">
                                    Reject
                                  </button>
                                </div>) : (<div className="text-[11px] text-slate-500">
                                  Decided by {m.decided_by} ({m.decided_at})
                                </div>)}
                            </div>))}
                      </div>
                    </div>)}
                </div>)}

              {/* ============================================================
                10. REPORTS & ARCHITECTURE DOCS TAB
               ============================================================ */}
              {activeTab === 'reports' && (<div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="nexus-glass-card rounded-2xl p-6 space-y-3">
                    <h2 className="font-display text-base font-bold text-[#091138]">
                      End-to-End Architecture &amp; Polyglot Persistence
                    </h2>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      <strong>NEXUS OPS</strong> runs a pure <strong>Python 3 + Waitress WSGI</strong>{' '}
                      backend paired with a <strong>JavaScript React</strong> Control Tower across 6
                      agents: <strong>Orchestrator</strong>, <strong>Inventory</strong>,{' '}
                      <strong>Procurement</strong>, <strong>Transport</strong>, <strong>Finance</strong>,
                      and <strong>Operations</strong>.
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      <strong>Dual-Database Storage:</strong> Operational workflows (BOM math, stock
                      reservation locks, POs, shipments, invoices) run inside atomic{' '}
                      <strong>SQLite WAL</strong> transactions, while authentication (bcrypt + JWT RBAC),
                      login sessions, employee audit trails, tasks, and approval mirrors persist in{' '}
                      <strong>MongoDB</strong>.
                    </p>
                    <div className="rounded-xl bg-[#0b0e38] p-4 font-mono text-[11px] text-sky-300 leading-relaxed">
                      Order Placed &rarr; 1. Inventory BOM &rarr; 2. Procurement Scoring &rarr; 3. Transport
                      Plan &rarr; 4. Finance Risk &rarr; 5. Operations Staging &rarr; 6. Orchestrator
                      Debate &amp; Human Approval &rarr; Transit &rarr; Material Receipt &rarr; Production &rarr;
                      QA &rarr; Final Dispatch &rarr; Delivered
                    </div>
                  </div>

                  <div className="nexus-glass-card rounded-2xl p-6 space-y-3">
                    <h2 className="font-display text-base font-bold text-[#091138] flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-[#7c3aed]"/>
                      AI Reasoning vs. Deterministic Rules &amp; Simulation
                    </h2>
                    <ul className="text-xs text-slate-600 space-y-2 list-disc pl-4">
                      <li>
                        <strong>Deterministic Guardrails (Zero Hallucinated Math):</strong> BOM explosion,
                        stock reservation uniqueness, MOQ minimums, &gt;15% price variance, &gt;30d overdue
                        audits, and human approval escalation gates run deterministically in Python.
                      </li>
                      <li>
                        <strong>Predictive ML &amp; Multi-Agent Optimization:</strong> Exponentially weighted
                        burn-rate &amp; days-of-supply forecasting (<code>forecast_material_burn_rate</code>),
                        Z-score invoice outlier detection, urgency-adaptive vendor scoring + split sourcing,
                        corridor milk-run freight consolidation, finite 2-line EDD capacity queuing, and
                        Propose&ndash;Critique&ndash;Resolve debate scoring.
                      </li>
                      <li>
                        <strong>Generative AI Copilot (<code>llm.py</code>):</strong> Optional Gemini layer
                        synthesizes management summaries, per-approval decision briefs, and live telemetry
                        Q&amp;A (<code>POST /api/ai/ask</code>) with seamless offline deterministic fallback.
                      </li>
                    </ul>
                  </div>

                  <div className="nexus-glass-card rounded-2xl p-6 space-y-3">
                    <h2 className="font-display text-base font-bold text-[#091138]">
                      Sample Synthetic Data &amp; Reproducibility
                    </h2>
                    <ul className="text-xs text-slate-600 space-y-2 list-disc pl-4">
                      <li>
                        <strong>Synthetic Dataset:</strong> Seeded cleanly from{' '}
                        <code>ops_control_tower/backend/seed.py</code> with 5 industrial SKUs (including{' '}
                        <em>Automated Conveyor Module CONV-400</em> and <em>Industrial Water Pump PUMP-100</em>),
                        8 raw materials, 5 regional vendors (24 quotes), sample shipments, and 4 audit invoices.
                      </li>
                      <li>
                        <strong>One-Click &amp; CLI Reset:</strong> Administrators can reset SQLite + synced
                        MongoDB telemetry via <strong>Reset Demo</strong> (<code>POST /api/reset</code>), or
                        run <code>python scripts/reproduce_demo.py</code> to reproduce order creation,
                        shortages, human approval, delay cascade, backup re-sourcing, and ROI metrics cleanly.
                      </li>
                    </ul>
                  </div>

                  <div className="nexus-glass-card rounded-2xl p-6 space-y-3">
                    <h2 className="font-display text-base font-bold text-[#091138] flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-amber-500"/>
                      Guardrails, Current Limitations &amp; Future Roadmap
                    </h2>
                    <ul className="text-xs text-slate-600 space-y-2 list-disc pl-4">
                      <li>
                        <strong>Enforced Guardrails:</strong> Medium/high-risk POs, delay re-sourcing, and
                        overpriced/duplicate invoice holds require explicit human sign-off; production cannot
                        begin until every inbound shipment arrives and material receipts are recorded.
                      </li>
                      <li>
                        <strong>Current Prototype Limitations:</strong> Single manufacturing hub (Coimbatore),
                        synthetic vendor quote matrix, static truck capacity tiers, and local SQLite +
                        MongoDB single-node storage.
                      </li>
                      <li>
                        <strong>Future Improvements:</strong> Bidirectional SAP/Odoo/Tally ERP webhooks, live
                        carrier GPS ETA streams, multi-plant inventory transfers, and PostgreSQL HA deployment.
                      </li>
                    </ul>
                  </div>
                </div>)}
            </>)}
        </main>
      </div>
    </div>);
}
