"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Calculator } from "lucide-react";
import { SectionHelp } from "@/components/SectionHelp";

interface MrpResult {
  engine: string;
  finished_sku: string;
  target_qty: number;
  forecast_daily_demand: number;
  capacity_days_required: number;
  capacity_feasible: boolean;
  total_procurement_cost_usd: number;
  assumptions: string[];
  shortages: Array<{
    sku: string;
    name: string;
    gross_requirement: number;
    available_unreserved: number;
    on_order_qty: number;
    net_shortage: number;
    recommended_order_qty: number;
    estimated_order_cost_usd: number;
    below_reorder_point: boolean;
  }>;
}

export function MrpAnalyticsView() {
  const [bomId, setBomId] = useState("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01");
  const [targetQty, setTargetQty] = useState("100");
  const [dailyCapacity, setDailyCapacity] = useState("20");
  const [mrpResult, setMrpResult] = useState<MrpResult | null>(null);

  const { data: boms = [] } = useQuery<Array<{ id: string; finished_sku: string; version: string }>>({
    queryKey: ["boms"],
    queryFn: async () => (await (await fetch("/api/boms")).json()).data ?? [],
  });

  const { data: analytics } = useQuery<{
    engine: string;
    total_inventory_value_usd: number;
    quarantined_value_usd: number;
    production_yield_pct: number;
    order_fulfillment_pct: number;
    equipment_uptime_pct: number;
    supplier_performance: Array<{ code: string; name: string; composite_score: number; on_time_rate: number; defect_rate: number; tier: string }>;
  }>({
    queryKey: ["operations-analytics"],
    queryFn: async () => (await (await fetch("/api/mrp-proxy")).json()).data,
  });

  const runMrp = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/mrp-proxy", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          bom_id: bomId,
          target_qty: Number(targetQty),
          daily_capacity_units: Number(dailyCapacity),
          horizon_days: 14,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error?.message || "MRP calculation failed");
      return json.data as MrpResult;
    },
    onSuccess: (d) => setMrpResult(d),
  });

  return (
    <div className="space-y-6">
      {analytics && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-5">
            <div className="text-xs text-[#737373]">Total inventory value</div>
            <div className="mt-2 text-2xl font-medium tabular-nums">
              ${analytics.total_inventory_value_usd.toLocaleString()}
            </div>
            <div className="mt-1 text-xs text-[#525252]">
              ${analytics.quarantined_value_usd.toLocaleString()} quarantined
            </div>
          </div>
          <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-5">
            <div className="text-xs text-[#737373]">Production yield</div>
            <div className="mt-2 text-2xl font-medium tabular-nums">{analytics.production_yield_pct}%</div>
            <div className="mt-1 text-xs text-[#525252]">Good output vs scrap</div>
          </div>
          <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-5">
            <div className="text-xs text-[#737373]">Order fulfillment</div>
            <div className="mt-2 text-2xl font-medium tabular-nums">{analytics.order_fulfillment_pct}%</div>
            <div className="mt-1 text-xs text-[#525252]">Delivered dispatches</div>
          </div>
          <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-5">
            <div className="text-xs text-[#737373]">Equipment uptime</div>
            <div className="mt-2 text-2xl font-medium tabular-nums">{analytics.equipment_uptime_pct}%</div>
            <div className="mt-1 text-xs text-[#525252]">Shift availability</div>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-xl border border-neutral-900/[0.08] bg-white p-6">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-[#0f766e]" strokeWidth={1.5} />
            <h2 className="text-base font-medium text-[#171717]">MRP shortage & capacity planner</h2>
            <SectionHelp
              title="MRP & capacity planner"
              what="Calculates raw material shortages, lead times, and line capacity for a target build."
              why="Powered by Python FastAPI so planners can spot shortages before releasing work orders."
            />
          </div>
          <p className="mt-0.5 text-sm text-[#525252]">
            Explodes BOM requirements against unreserved stock and open purchase orders
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runMrp.mutate();
            }}
            className="mt-4 grid gap-3 sm:grid-cols-4"
          >
            <select
              value={bomId}
              onChange={(e) => setBomId(e.target.value)}
              className="sm:col-span-2 h-9 rounded-lg border border-neutral-900/15 bg-white px-2.5 text-sm"
            >
              {boms.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.finished_sku} ({b.version})
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              value={targetQty}
              onChange={(e) => setTargetQty(e.target.value)}
              placeholder="Target qty"
              className="h-9 rounded-lg border border-neutral-900/15 px-3 text-sm tabular-nums"
            />
            <button
              type="submit"
              disabled={runMrp.isPending}
              className="h-9 rounded-lg bg-[#0f766e] text-sm font-medium text-white hover:bg-[#115e59]"
            >
              {runMrp.isPending ? "Running..." : "Run MRP"}
            </button>
          </form>

          {mrpResult && (
            <div className="mt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-neutral-50 px-3 py-2.5 text-xs">
                <span>
                  Capacity required: <strong className="font-mono">{mrpResult.capacity_days_required} days</strong> (
                  {mrpResult.capacity_feasible ? "Feasible" : "Exceeds 14d horizon"})
                </span>
                <span className="font-mono">
                  Est. replenishment: ${mrpResult.total_procurement_cost_usd.toLocaleString()}
                </span>
              </div>

              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-neutral-900/[0.08] text-[#737373]">
                    <th className="py-2 pr-3 font-medium">Component</th>
                    <th className="py-2 pr-3 font-medium text-right">Need</th>
                    <th className="py-2 pr-3 font-medium text-right">Free</th>
                    <th className="py-2 pr-3 font-medium text-right">Shortage</th>
                    <th className="py-2 font-medium text-right">Rec. order</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-900/[0.06]">
                  {mrpResult.shortages.map((s) => (
                    <tr key={s.sku}>
                      <td className="py-2.5 pr-3 font-mono text-[#171717]">{s.sku}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{s.gross_requirement}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{s.available_unreserved}</td>
                      <td className={`py-2.5 pr-3 text-right font-mono tabular-nums ${s.net_shortage > 0 ? "text-[#dc2626] font-medium" : ""}`}>
                        {s.net_shortage}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#0f766e]">
                        {s.recommended_order_qty}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <ul className="space-y-1 text-xs text-[#737373]">
                {mrpResult.assumptions.map((a) => (
                  <li key={a}>· {a}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-neutral-900/[0.08] bg-white p-6">
          <h2 className="text-base font-medium text-[#171717]">Supplier performance ranking</h2>
          <div className="mt-4 space-y-3">
            {(analytics?.supplier_performance ?? []).map((s) => (
              <div key={s.code} className="rounded-lg border border-neutral-900/[0.06] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#171717]">{s.name}</span>
                  <span className="font-mono text-xs text-[#0f766e]">{s.composite_score} pts</span>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-[#525252]">
                  <span>On-time {s.on_time_rate}% · Defect {s.defect_rate}%</span>
                  <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[11px]">{s.tier}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
