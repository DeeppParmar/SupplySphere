export type UserRole =
  | "procurement_officer"
  | "supplier"
  | "warehouse_operator"
  | "production_planner"
  | "quality_inspector"
  | "finance_officer";

export type NavSection =
  | "overview"
  | "procurement"
  | "supplier_portal"
  | "warehouse"
  | "production"
  | "quality"
  | "billing"
  | "mrp_analytics"
  | "incidents";

export interface RoleDefinition {
  role: UserRole;
  label: string;
  shortTitle: string;
  tier: number;
  scopeSummary: string;
  approvalLimitUsd: number;
  defaultSection: NavSection;
  allowedSections: NavSection[];
  permissions: string[];
}

export const ROLE_HIERARCHY: Record<UserRole, RoleDefinition> = {
  finance_officer: {
    role: "finance_officer",
    label: "Finance Officer",
    shortTitle: "Finance & Audit",
    tier: 1,
    scopeSummary: "All plants · Executive approvals > $25,000 · Billing & Audit",
    approvalLimitUsd: 500000,
    defaultSection: "billing",
    allowedSections: ["overview", "billing", "mrp_analytics", "incidents"],
    permissions: [
      "po:read",
      "po:approve_high",
      "billing:manage",
      "billing:pay",
      "dispatch:invoice",
      "audit:read",
      "analytics:read",
    ],
  },
  procurement_officer: {
    role: "procurement_officer",
    label: "Procurement Officer",
    shortTitle: "Procurement",
    tier: 2,
    scopeSummary: "All plants · PO approval up to $25,000 · Suppliers & MRP",
    approvalLimitUsd: 25000,
    defaultSection: "procurement",
    allowedSections: ["overview", "procurement", "mrp_analytics"],
    permissions: [
      "supplier:read",
      "supplier:write",
      "po:read",
      "po:write",
      "po:approve",
      "integrations:import",
      "analytics:read",
    ],
  },
  production_planner: {
    role: "production_planner",
    label: "Production Planner",
    shortTitle: "Production",
    tier: 2,
    scopeSummary: "Assigned plant (WH-PUNE-01) · BOMs, Work Orders & MRP",
    approvalLimitUsd: 10000,
    defaultSection: "production",
    allowedSections: ["overview", "production", "mrp_analytics", "incidents"],
    permissions: [
      "bom:read",
      "bom:write",
      "wo:read",
      "wo:write",
      "wo:reserve",
      "wo:produce",
      "inventory:read",
      "analytics:read",
      "incidents:simulate",
    ],
  },
  warehouse_operator: {
    role: "warehouse_operator",
    label: "Warehouse Operator",
    shortTitle: "Warehouse & Dispatch",
    tier: 3,
    scopeSummary: "Assigned warehouse (WH-PUNE-01) · Receipts, Stock & Trucks",
    approvalLimitUsd: 2500,
    defaultSection: "warehouse",
    allowedSections: ["overview", "warehouse", "incidents"],
    permissions: [
      "po:read",
      "receipt:write",
      "inventory:read",
      "inventory:adjust",
      "dispatch:read",
      "dispatch:write",
      "integrations:scan",
      "incidents:simulate",
    ],
  },
  quality_inspector: {
    role: "quality_inspector",
    label: "Quality Inspector",
    shortTitle: "Quality Assurance",
    tier: 3,
    scopeSummary: "Assigned plant (WH-PUNE-01) · Batch Holds & Inspections",
    approvalLimitUsd: 0,
    defaultSection: "quality",
    allowedSections: ["overview", "quality", "incidents"],
    permissions: [
      "quality:read",
      "quality:decide",
      "inventory:read",
      "incidents:simulate",
    ],
  },
  supplier: {
    role: "supplier",
    label: "Supplier Portal",
    shortTitle: "External Supplier",
    tier: 4,
    scopeSummary: "Strictly scoped to own Supplier ID · Own POs & Invoices only",
    approvalLimitUsd: 0,
    defaultSection: "supplier_portal",
    allowedSections: ["supplier_portal"],
    permissions: ["po:read_own", "po:acknowledge", "billing:submit_invoice"],
  },
};

export function hasPermission(role: UserRole, permission: string): boolean {
  return ROLE_HIERARCHY[role]?.permissions.includes(permission) ?? false;
}
