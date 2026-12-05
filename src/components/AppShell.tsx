"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CheckSquare,
  CreditCard,
  Factory,
  LayoutDashboard,
  LogOut,
  Package,
  ShoppingCart,
  Wrench,
} from "lucide-react";
import { NavSection, ROLE_HIERARCHY, UserRole } from "@/lib/rbac";
import { OverviewView } from "./views/OverviewView";
import { ProcurementView } from "./views/ProcurementView";
import { SupplierPortalView } from "./views/SupplierPortalView";
import { WarehouseView } from "./views/WarehouseView";
import { ProductionView } from "./views/ProductionView";
import { QualityView } from "./views/QualityView";
import { BillingFinanceView } from "./views/BillingFinanceView";
import { MrpAnalyticsView } from "./views/MrpAnalyticsView";
import { IncidentsView } from "./views/IncidentsView";

interface CurrentUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  department: string;
  approval_limit_usd: number;
}

const NAV_ITEMS: Record<NavSection, { label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }> = {
  overview: { label: "Overview", icon: LayoutDashboard },
  procurement: { label: "Procurement", icon: ShoppingCart },
  supplier_portal: { label: "Supplier portal", icon: Building2 },
  warehouse: { label: "Warehouse & dispatch", icon: Package },
  production: { label: "Production & BOMs", icon: Wrench },
  quality: { label: "Quality assurance", icon: CheckSquare },
  billing: { label: "Billing & approvals", icon: CreditCard },
  mrp_analytics: { label: "MRP & analytics", icon: BarChart3 },
  incidents: { label: "Incident drill", icon: AlertTriangle },
};

export function AppShell({
  user,
  onLogout,
}: {
  user: CurrentUser;
  onLogout: () => void;
}) {
  const meta = ROLE_HIERARCHY[user.role];
  const [section, setSection] = useState<NavSection>(meta.defaultSection);

  const activeNav = meta.allowedSections.includes(section) ? section : meta.defaultSection;

  return (
    <div className="flex min-h-screen bg-[#fafafa] text-[#171717]">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-neutral-900/[0.08] bg-white p-4 md:flex">
        <div className="flex items-center gap-2.5 px-2 py-1.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0f766e] text-white">
            <Factory className="h-4 w-4" strokeWidth={1.5} />
          </div>
          <span className="text-base font-semibold tracking-tight text-[#171717]">SupplySphere</span>
        </div>

        <div className="mt-6">
          <div className="px-2 text-xs font-medium text-[#737373]">Workspace</div>
          <nav className="mt-2 space-y-1" aria-label="Primary navigation">
            {meta.allowedSections.map((key) => {
              const item = NAV_ITEMS[key];
              const Icon = item.icon;
              const isActive = activeNav === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSection(key)}
                  className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors ${
                    isActive
                      ? "bg-neutral-100 font-medium text-[#171717]"
                      : "text-[#525252] hover:bg-neutral-50 hover:text-[#171717]"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? "text-[#0f766e]" : "text-[#737373]"}`}
                    strokeWidth={1.5}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto rounded-xl border border-neutral-900/[0.08] bg-[#fafafa] p-3">
          <div className="text-xs font-medium text-[#171717]">{user.full_name}</div>
          <div className="mt-0.5 text-xs text-[#525252]">{meta.label}</div>
          <div className="mt-2 font-mono text-[11px] text-[#737373]">
            Tier {meta.tier} · Limit ${user.approval_limit_usd.toLocaleString()}
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="mt-3 flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-neutral-900/10 bg-white text-xs font-medium text-[#171717] hover:bg-neutral-100"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-neutral-900/[0.08] bg-white px-6">
          <div className="flex items-center gap-3">
            <h1 className="text-base font-medium text-[#171717]">{NAV_ITEMS[activeNav].label}</h1>
            <span className="hidden rounded-md bg-neutral-100 px-2 py-0.5 text-xs text-[#525252] sm:inline-block">
              {meta.scopeSummary}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <a
              href="/docs"
              className="text-xs font-medium text-[#525252] hover:text-[#171717]"
            >
              API docs
            </a>
            <button
              type="button"
              onClick={onLogout}
              className="text-xs font-medium text-[#525252] hover:text-[#171717] md:hidden"
            >
              Sign out
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-6">
          {activeNav === "overview" && <OverviewView role={user.role} onNavigate={setSection} />}
          {activeNav === "procurement" && <ProcurementView approvalLimit={user.approval_limit_usd} />}
          {activeNav === "supplier_portal" && <SupplierPortalView />}
          {activeNav === "warehouse" && <WarehouseView />}
          {activeNav === "production" && <ProductionView />}
          {activeNav === "quality" && <QualityView />}
          {activeNav === "billing" && <BillingFinanceView />}
          {activeNav === "mrp_analytics" && <MrpAnalyticsView />}
          {activeNav === "incidents" && <IncidentsView />}
        </main>
      </div>
    </div>
  );
}
