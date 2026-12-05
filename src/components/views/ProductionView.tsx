"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Play, Plus, CheckCircle2 } from "lucide-react";
import { ConfirmModal } from "@/components/ConfirmModal";
import { SectionHelp } from "@/components/SectionHelp";

interface WorkOrderRow {
  id: string;
  wo_number: string;
  finished_sku: string;
  finished_name: string;
  bom_version: string;
  warehouse_code: string;
  target_qty: string;
  produced_qty: string;
  status: string;
  priority: string;
  reservations: Array<{ id: string; sku: string; batch_number: string; reserved_qty: string; status: string }>;
}

export function ProductionView() {
  const qc = useQueryClient();
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [completeTarget, setCompleteTarget] = useState<WorkOrderRow | null>(null);
  const [reserveTarget, setReserveTarget] = useState<WorkOrderRow | null>(null);
  const [producedQty, setProducedQty] = useState("20");
  const [scrapQty, setScrapQty] = useState("0");

  // New WO form
  const [bomId, setBomId] = useState("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01");
  const [targetQty, setTargetQty] = useState("25");
  const [priority, setPriority] = useState("normal");

  const { data: wos = [] } = useQuery<WorkOrderRow[]>({
    queryKey: ["work-orders"],
    queryFn: async () => (await (await fetch("/api/work-orders")).json()).data ?? [],
  });

  const { data: boms = [] } = useQuery<
    Array<{
      id: string;
      finished_sku: string;
      finished_name: string;
      version: string;
      name: string;
      lines: Array<{ id: string; component_sku: string; qty_per_unit: string; uom: string }>;
    }>
  >({
    queryKey: ["boms"],
    queryFn: async () => (await (await fetch("/api/boms")).json()).data ?? [],
  });

  const createWo = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/work-orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          bom_id: bomId,
          warehouse_id: "11111111-1111-4111-8111-111111111101",
          target_qty: Number(targetQty),
          priority,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error?.message || "Failed to create work order");
      return json.data;
    },
    onSuccess: (data) => {
      setFeedback({ type: "ok", text: `Work order ${data.wo_number} created` });
      qc.invalidateQueries({ queryKey: ["work-orders"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (err: Error) => setFeedback({ type: "err", text: err.message }),
  });

  const woAction = useMutation({
    mutationFn: async (vars: { id: string; action: "reserve" | "start" | "complete"; produced_qty?: number; scrap_qty?: number }) => {
      const res = await fetch(`/api/work-orders/${vars.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...vars,
          bin_id: "22222222-2222-4222-8222-222222222203",
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error?.message || "Work order action failed");
      return json.data;
    },
    onSuccess: (_data, vars) => {
      setCompleteTarget(null);
      setReserveTarget(null);
      setFeedback({ type: "ok", text: `Work order updated (${vars.action})` });
      qc.invalidateQueries({ queryKey: ["work-orders"] });
      qc.invalidateQueries({ queryKey: ["inventory"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (err: Error) => {
      setCompleteTarget(null);
      setReserveTarget(null);
      setFeedback({ type: "err", text: err.message });
    },
  });

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-[#dc2626]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-xl border border-neutral-900/[0.08] bg-white p-6">
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-medium text-[#171717]">Production work orders</h2>
            <SectionHelp
              title="Work orders & reservations"
              what="Lock raw materials for a build, run production, and record finished output."
              why="Row-level FIFO locking stops two work orders from claiming the same stock."
            />
          </div>
          <p className="mt-0.5 text-sm text-[#525252]">
            Reserve materials atomically with FIFO batch locking, start runs, and record finished output
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-900/[0.08] text-xs text-[#737373]">
                  <th className="py-2.5 pr-4 font-medium">Order</th>
                  <th className="py-2.5 pr-4 font-medium">Finished item</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Target / Done</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-900/[0.06]">
                {wos.map((w) => (
                  <tr key={w.id}>
                    <td className="py-3 pr-4">
                      <div className="font-mono text-xs text-[#171717]">{w.wo_number}</div>
                      <div className="text-xs text-[#737373]">{w.priority}</div>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="text-[#171717]">{w.finished_name}</div>
                      <div className="font-mono text-xs text-[#737373]">
                        {w.finished_sku} · BOM {w.bom_version}
                      </div>
                      {w.reservations.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {w.reservations.map((r) => (
                            <span key={r.id} className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] text-[#525252]">
                              {r.sku}: {r.reserved_qty} ({r.batch_number})
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#171717]">
                      {w.produced_qty} / {w.target_qty}
                    </td>
                    <td className="py-3 pr-4">
                      <span className="rounded-md bg-neutral-100 px-2 py-0.5 text-xs text-[#525252]">
                        {w.status.replace("_", " ")}
                      </span>
                    </td>
                    <td className="py-3 text-right space-x-2">
                      {w.status === "draft" && (
                        <button
                          type="button"
                          onClick={() => setReserveTarget(w)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0f766e] px-3 text-xs font-medium text-white hover:bg-[#115e59]"
                        >
                          <Lock className="h-3.5 w-3.5" strokeWidth={1.5} />
                          Reserve materials
                        </button>
                      )}
                      {w.status === "released" && (
                        <>
                          <button
                            type="button"
                            onClick={() => woAction.mutate({ id: w.id, action: "start" })}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-neutral-900/15 bg-white px-3 text-xs font-medium text-[#171717] hover:bg-neutral-50"
                          >
                            <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
                            Start run
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCompleteTarget(w);
                              setProducedQty(w.target_qty);
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0f766e] px-3 text-xs font-medium text-white hover:bg-[#115e59]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                            Complete
                          </button>
                        </>
                      )}
                      {w.status === "in_progress" && (
                        <button
                          type="button"
                          onClick={() => {
                            setCompleteTarget(w);
                            setProducedQty(w.target_qty);
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0f766e] px-3 text-xs font-medium text-white hover:bg-[#115e59]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                          Record output
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-6">
          <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-6">
            <h2 className="text-base font-medium text-[#171717]">New work order</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createWo.mutate();
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="block text-xs font-medium text-[#525252]">Bill of materials</label>
                <select
                  value={bomId}
                  onChange={(e) => setBomId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 bg-white px-2.5 text-sm"
                >
                  {boms.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.finished_sku} · {b.version}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#525252]">Target qty</label>
                  <input
                    type="number"
                    min="1"
                    value={targetQty}
                    onChange={(e) => setTargetQty(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 px-2.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525252]">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 bg-white px-2.5 text-sm"
                  >
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={createWo.isPending}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#0f766e] text-sm font-medium text-white hover:bg-[#115e59]"
              >
                <Plus className="h-4 w-4" strokeWidth={1.5} />
                Create work order
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-6">
            <h2 className="text-base font-medium text-[#171717]">Active BOM versions</h2>
            <div className="mt-3 space-y-3">
              {boms.map((b) => (
                <div key={b.id} className="rounded-lg border border-neutral-900/[0.06] p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-medium text-[#171717]">{b.finished_sku}</span>
                    <span className="font-mono text-xs text-[#0f766e]">{b.version}</span>
                  </div>
                  <div className="mt-1 text-xs text-[#525252]">{b.name}</div>
                  <div className="mt-2 space-y-0.5 font-mono text-[11px] text-[#737373]">
                    {b.lines.map((l) => (
                      <div key={l.id}>
                        {l.qty_per_unit} {l.uom} × {l.component_sku}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(reserveTarget)}
        title={`Reserve materials for ${reserveTarget?.wo_number}`}
        description={`Atomically lock BOM components (FIFO from passed batches) for ${reserveTarget?.target_qty} units of ${reserveTarget?.finished_sku}.`}
        confirmLabel="Confirm reservation"
        busy={woAction.isPending}
        onCancel={() => setReserveTarget(null)}
        onConfirm={() => reserveTarget && woAction.mutate({ id: reserveTarget.id, action: "reserve" })}
      />

      <ConfirmModal
        open={Boolean(completeTarget)}
        title={`Complete ${completeTarget?.wo_number}`}
        description={`Consume reserved materials and create a finished-goods batch for ${completeTarget?.finished_sku}.`}
        confirmLabel="Record production output"
        busy={woAction.isPending}
        onCancel={() => setCompleteTarget(null)}
        onConfirm={() =>
          completeTarget &&
          woAction.mutate({
            id: completeTarget.id,
            action: "complete",
            produced_qty: Number(producedQty),
            scrap_qty: Number(scrapQty),
          })
        }
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#525252]">Good units produced</label>
            <input
              type="number"
              min="1"
              value={producedQty}
              onChange={(e) => setProducedQty(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#525252]">Scrap units</label>
            <input
              type="number"
              min="0"
              value={scrapQty}
              onChange={(e) => setScrapQty(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 px-3 text-sm tabular-nums"
            />
          </div>
        </div>
      </ConfirmModal>
    </div>
  );
}
