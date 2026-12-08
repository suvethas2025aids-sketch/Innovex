export const CORE_CAPABILITIES = [
  {
    id: 'unified-management',
    title: 'Unified Enterprise Management',
    description: 'CRM, ERP, Inventory, Finance & more',
    iconKey: 'unified',
    tagline: 'Single Operational Command Center',
    overview:
      'Bring CRM, ERP, inventory, procurement, and finance telemetry into one synchronized operational graph so every AI agent and team member works from live ground truth.',
    highlights: [
      'Real-time bi-directional sync across ERP, CRM, ledger, and warehouse systems',
      'Unified role-based workspace replacing fragmented departmental spreadsheets',
      'Live cross-functional lineage linking orders, stock levels, and cash flow',
    ],
    metrics: [
      { label: 'Systems Unified', value: '12+ Core' },
      { label: 'Sync Latency', value: '< 1.2 sec' },
      { label: 'Data Accuracy', value: '99.8%' },
    ],
    dashboardPage: 'inventory',
  },
  {
    id: 'department-agents',
    title: 'Department AI Agents',
    description: 'Monitor & Assist Departments',
    iconKey: 'agents',
    tagline: '6 Specialized Autonomous Agents',
    overview:
      'Deploy dedicated AI agents tailored for Sales, Inventory, Procurement, Finance, Logistics, and Support—monitoring KPIs 24/7 and surfacing proactive recommendations.',
    highlights: [
      'Domain-tuned agents with guardrails and approval thresholds per department',
      'Continuous anomaly detection across supplier delays, stockouts, and invoices',
      'Natural-language copilot briefs tailored to executives and floor managers',
    ],
    metrics: [
      { label: 'Dedicated Agents', value: '6 Active' },
      { label: 'Coverage', value: '24/7 Live' },
      { label: 'Avg Response', value: '2.3 sec' },
    ],
    dashboardPage: 'agents',
  },
  {
    id: 'multi-agent-collab',
    title: 'Multi-Agent Collaboration',
    description: 'Share Insights & Recommend Solutions',
    iconKey: 'collaboration',
    tagline: 'Cross-Department AI Coordination',
    overview:
      'When demand spikes or a vendor slips, NEXUS OPS agents automatically negotiate across inventory, procurement, and finance to propose coordinated, margin-safe plans.',
    highlights: [
      'Shared context bus allowing agents to exchange verified operational signals',
      'Automatic cross-impact checks before executing purchase or pricing changes',
      'Transparent reasoning logs showing why each department agent agreed',
    ],
    metrics: [
      { label: 'Cross-Team Speed', value: '4.5x Faster' },
      { label: 'Stockout Drops', value: '-41%' },
      { label: 'Resolution Rate', value: '96.7%' },
    ],
    dashboardPage: 'procurement',
  },
  {
    id: 'what-if-simulator',
    title: 'AI What-If Simulator',
    description: 'Predict & Plan Ahead',
    iconKey: 'simulator',
    tagline: 'Scenario Modeling & Risk Forecasting',
    overview:
      'Test supplier disruptions, seasonal demand surges, pricing changes, or budget shifts inside a digital twin of your operations before committing real capital.',
    highlights: [
      'Monte Carlo and multi-agent scenario projections in seconds',
      'Side-by-side P&L, cash flow, and SLA delivery impact comparisons',
      'One-click promotion of winning scenarios into live operational playbooks',
    ],
    metrics: [
      { label: 'Forecast Accuracy', value: '97.4%' },
      { label: 'Scenario Runtime', value: '3.1 sec' },
      { label: 'Planning Horizon', value: '12 Months' },
    ],
    dashboardPage: 'overview',
  },
  {
    id: 'agent-debate',
    title: 'Agent Debate & Decision System',
    description: 'Compare Solutions with Evidence',
    iconKey: 'debate',
    tagline: 'Evidence-Backed Executive Decisions',
    overview:
      'Eliminate single-model blind spots by letting specialized agents debate competing strategies—weighing cost, speed, and risk with citations from your live enterprise data.',
    highlights: [
      'Structured pros, cons, and confidence scores backed by verifiable metrics',
      'Automated policy and compliance checks before any action is approved',
      'Full audit trail for governance, board reviews, and regulatory audits',
    ],
    metrics: [
      { label: 'Decision Quality', value: '+34%' },
      { label: 'Audit Traceability', value: '100%' },
      { label: 'Policy Violations', value: '0' },
    ],
    dashboardPage: 'approvals',
  },
  {
    id: 'operations-automation',
    title: 'Operations Automation',
    description: 'Track Workflows & Reduce Delays',
    iconKey: 'automation',
    tagline: 'End-to-End Autonomous Execution',
    overview:
      'Automate recurring approvals, purchase orders, fulfillment routing, and financial reconciliations with human-in-the-loop escalation whenever exceptions occur.',
    highlights: [
      'Visual workflow orchestration connected to existing APIs and webhooks',
      'Smart SLA tracking that spots bottlenecks before orders run late',
      'Instant rollback and human approval gates for high-value transactions',
    ],
    metrics: [
      { label: 'Delay Reduction', value: '-58%' },
      { label: 'Manual Work Saved', value: '72%' },
      { label: 'On-Time Delivery', value: '96.7%' },
    ],
    dashboardPage: 'operations',
  },
];

export const HERO_METRICS = [
  {
    id: 'metric-agents',
    title: '6 AI Agents',
    subtitle: 'For Every Department',
    iconKey: 'agents',
    capabilityId: 'department-agents',
  },
  {
    id: 'metric-insights',
    title: 'Real-Time Insights',
    subtitle: 'Drive Smart Decisions',
    iconKey: 'insights',
    capabilityId: 'what-if-simulator',
  },
  {
    id: 'metric-efficiency',
    title: 'Greater Efficiency',
    subtitle: 'Grow Faster',
    iconKey: 'efficiency',
    capabilityId: 'operations-automation',
  },
];

export const PROJECT_HIGHLIGHTS = [
  {
    id: 'real-time-analytics',
    title: 'Real-Time Analytics',
    iconKey: 'analytics',
    capabilityId: 'unified-management',
    summary: 'Live streaming operational KPIs across every facility and department.',
  },
  {
    id: 'predictive-insights',
    title: 'Predictive Insights',
    iconKey: 'predictive',
    capabilityId: 'what-if-simulator',
    summary: 'Forecast demand shifts, lead times, and revenue trends before they occur.',
  },
  {
    id: 'risk-detection',
    title: 'Risk Detection',
    iconKey: 'risk',
    capabilityId: 'agent-debate',
    summary: 'Proactively identify supplier bottlenecks, anomalies, and SLA risks.',
  },
  {
    id: 'scalable-growth',
    title: 'Scalable Growth',
    iconKey: 'growth',
    capabilityId: 'multi-agent-collab',
    summary: 'Expand seamlessly from regional teams to global multi-entity operations.',
  },
  {
    id: 'smart-alerts',
    title: 'Smart Alerts',
    iconKey: 'alerts',
    capabilityId: 'department-agents',
    summary: 'Context-rich, noise-free alerts routed directly to the right decision maker.',
  },
];

export const WHY_CHOOSE_ITEMS = [
  {
    id: 'faster-operations',
    title: 'Faster Operations',
    iconKey: 'faster',
    summary: 'Cut cross-department handoff times with autonomous AI coordination.',
  },
  {
    id: 'higher-productivity',
    title: 'Higher Productivity',
    iconKey: 'productivity',
    summary: 'Free teams from repetitive data entry so they focus on high-value strategy.',
  },
  {
    id: 'reduced-bottlenecks',
    title: 'Reduced Bottlenecks',
    iconKey: 'bottlenecks',
    summary: 'Detect workflow stalls early and reroute approvals automatically.',
  },
  {
    id: 'scalable-architecture',
    title: 'Scalable Architecture',
    iconKey: 'scalable',
    summary: 'Cloud-native multi-agent backbone built for high-volume enterprise scale.',
  },
  {
    id: 'seamless-integration',
    title: 'Seamless Integration',
    iconKey: 'seamless',
    summary: 'Connect natively with SAP, Salesforce, NetSuite, Slack, and custom APIs.',
  },
];

export const NAV_DROPDOWNS = {
  About: [
    { title: 'About NEXUS OPS', subtitle: 'Our mission & multi-agent architecture', targetSection: 'about' },
    { title: 'Why Choose NEXUS OPS?', subtitle: 'Built for smarter, faster business', targetSection: 'why-choose' },
    { title: 'Live Control Tower', subtitle: 'Open full multi-agent dashboard', dashboardPage: 'overview' },
  ],
  Solutions: [
    { title: 'Orders & BOM Planner', subtitle: 'Choose product types & place orders', dashboardPage: 'orders' },
    { title: 'Inventory Management', subtitle: 'Live stock levels, shortages & buffers', dashboardPage: 'inventory' },
    { title: 'Procurement & Vendors', subtitle: 'Supplier scoring & purchase orders', dashboardPage: 'procurement' },
    { title: 'Transport & Fleet ETA', subtitle: 'Vehicle sizing & delay simulation', dashboardPage: 'transport' },
    { title: 'Finance & Invoice Audit', subtitle: 'Duplicate, overcharge & overdue checks', dashboardPage: 'finance' },
  ],
  Products: [
    { title: 'Dashboard Overview', subtitle: 'Live Operations Map & AI What-If Simulator', dashboardPage: 'overview' },
    { title: '6 Department AI Agents', subtitle: 'Live activity log & agent network', dashboardPage: 'agents' },
    { title: 'Operations 7-Stage Control', subtitle: 'Track production & dispatch milestones', dashboardPage: 'operations' },
    { title: 'Human Approval Queue', subtitle: 'Review, modify & approve high-risk POs', dashboardPage: 'approvals' },
  ],
  Insights: [
    { title: 'Live Operations Dashboard', subtitle: 'Open full interactive Control Tower', dashboardPage: 'overview' },
    { title: 'Project Highlights', subtitle: 'Real-time analytics & smart alerts', targetSection: 'highlights' },
    { title: 'Multi-Agent Audit Log', subtitle: 'Inspect real-time AI decisions', dashboardPage: 'agents' },
  ],
};
