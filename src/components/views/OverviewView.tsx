"use client";

import { useQuery } from "@tanstack/react-query";
import { StockChartRow, StockHealthChart } from "@/components/StockHealthChart";
import { NavSection, ROLE_HIERARCHY, UserRole } from "@/lib/rbac";

interface OverviewProps {
  role: UserRole;
  onNavigate: (sec: NavSection) => void;
}

export function OverviewView({ role, onNavigate }: OverviewProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["overview"],
    queryFn: async () => {
      const res = await fetch("/api/overview");
      const json = await res.json();
      if (!json.ok) throw new Error(json.error?.message || "Failed to load overview");
      return json.data as {
        scope: string;
        kpis: {
          open_pos: number;
          pending_approval: number;
          unbilled_po_usd: number;
          active_wos: number;
          completed_wos: number;
          pending_qc: number;
          held_batches: number;
          ready_dispatches: number;
          unbilled_dispatch_usd: number;
        };
        stockChart: StockChartRow[];
      };
    },
  });

  if (isLoading) return <div className="text-sm text-[#737373]">Loading operations summary...</div>;
  if (error || !data) return <div className="text-sm text-[#dc2626]">Could not load overview</div>;

  const k = data.kpis;
  const meta = ROLE_HIERARCHY[role];

  const statsByRole: Record<UserRole, Array<{ label: string; value: string; note: string; target: NavSection }>> = {
    finance_officer: [
      { label: "Pending high-value approvals", value: String(k.pending_approval), note: "Orders awaiting sign-off", target: "billing" },
      { label: "Payable PO balance", value: `$${k.unbilled_po_usd.toLocaleString()}`, note: "Unbilled or awaiting payment", target: "billing" },
      { label: "Unbilled dispatches", value: `$${k.unbilled_dispatch_usd.toLocaleString()}`, note: "Ready for customer invoicing", target: "billing" },
      { label: "Held quality batches", value: String(k.held_batches), note: "Inventory value quarantined", target: "mrp_analytics" },
    ],
    procurement_officer: [
      { label: "Open purchase orders", value: String(k.open_pos), note: `${k.pending_approval} pending approval`, target: "procurement" },
      { label: "Low-stock items", value: String(data.stockChart.filter((r) => r.available < r.reorder_point).length), note: "Below reorder threshold", target: "mrp_analytics" },
      { label: "Payable PO volume", value: `$${k.unbilled_po_usd.toLocaleString()}`, note: "Active supplier commitments", target: "procurement" },
      { label: "Ready dispatches", value: String(k.ready_dispatches), note: "Outbound orders staged", target: "overview" },
    ],
    production_planner: [
      { label: "Active work orders", value: String(k.active_wos), note: `${k.completed_wos} completed`, target: "production" },
      { label: "Low-stock components", value: String(data.stockChart.filter((r) => r.available < r.reorder_point).length), note: "Check MRP before release", target: "mrp_analytics" },
      { label: "Pending QC batches", value: String(k.pending_qc), note: "Awaiting release for use", target: "production" },
      { label: "Held batches", value: String(k.held_batches), note: "Excluded from reservation", target: "incidents" },
    ],
    warehouse_operator: [
      { label: "Ready for truck dispatch", value: String(k.ready_dispatches), note: "Assign carrier & driver", target: "warehouse" },
      { label: "Open incoming POs", value: String(k.open_pos), note: "Available for goods receipt", target: "warehouse" },
      { label: "Pending QC putaway", value: String(k.pending_qc), note: "Awaiting quality check", target: "warehouse" },
      { label: "Quarantined batches", value: String(k.held_batches), note: "Blocked from dispatch", target: "incidents" },
    ],
    quality_inspector: [
      { label: "Pending inspections", value: String(k.pending_qc), note: "Incoming & finished batches", target: "quality" },
      { label: "Batches on hold", value: String(k.held_batches), note: "Requires disposition", target: "quality" },
      { label: "Active work orders", value: String(k.active_wos), note: "Producing output batches", target: "quality" },
      { label: "Ready dispatches", value: String(k.ready_dispatches), note: "Verified passed lots only", target: "quality" },
    ],
    supplier: [],
  };

  const cards = statsByRole[role] ?? [];
  const lowStockItems = data.stockChart.filter((r) => r.available < r.reorder_point);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <button
            key={c.label}
            type="button"
            onClick={() => onNavigate(c.target)}
            className="rounded-xl border border-neutral-900/[0.08] bg-white p-5 text-left transition-colors hover:border-[#0f766e]/40"
          >
            <div className="text-xs text-[#737373]">{c.label}</div>
            <div className="mt-2 text-2xl font-medium tracking-tight text-[#171717] tabular-nums">
              {c.value}
            </div>
            <div className="mt-1.5 text-xs text-[#525252]">{c.note}</div>
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <StockHealthChart rows={data.stockChart} />
        </div>

        <div className="lg:col-span-4 rounded-xl border border-neutral-900/[0.08] bg-white p-6">
          <h2 className="text-base font-medium text-[#171717]">Role scope & priorities</h2>
          <p className="mt-1 text-sm text-[#525252]">{meta.scopeSummary}</p>

          <div className="mt-5 space-y-3">
            <div className="text-xs font-medium text-[#737373]">Items below reorder point</div>
            {lowStockItems.length === 0 ? (
              <div className="rounded-lg bg-neutral-50 px-3 py-2.5 text-sm text-[#525252]">
                All items are above reorder thresholds
              </div>
            ) : (
              lowStockItems.map((item) => (
                <div
                  key={item.sku}
                  className="flex items-center justify-between rounded-lg border border-neutral-900/[0.06] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-xs text-[#171717]">{item.sku}</div>
                    <div className="truncate text-xs text-[#525252]">{item.name}</div>
                  </div>
                  <div className="text-right font-mono text-xs tabular-nums text-[#dc2626] shrink-0">
                    {item.available} / {item.reorder_point} {item.base_uom}
                  </div>
                </div>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate(meta.defaultSection)}
            className="mt-6 h-9 w-full rounded-lg bg-[#0f766e] text-sm font-medium text-white transition-colors hover:bg-[#115e59]"
          >
            Open {meta.shortTitle} workspace
          </button>
        </div>
      </div>
    </div>
  );
}
