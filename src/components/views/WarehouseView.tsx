"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PackageCheck, QrCode, Truck } from "lucide-react";
import { ConfirmModal } from "@/components/ConfirmModal";
import { SectionHelp } from "@/components/SectionHelp";

interface DispatchRow {
  id: string;
  dispatch_number: string;
  customer_name: string;
  destination_address: string;
  carrier: string;
  truck_id: string;
  driver_name: string;
  tracking_number: string;
  status: string;
  total_value_usd: string;
  billing_status: string;
}

interface BatchRow {
  id: string;
  batch_number: string;
  sku: string;
  item_name: string;
  base_uom: string;
  on_hand_qty: string;
  reserved_qty: string;
  quality_status: string;
  bin_code: string | null;
}

const TRUCK_FLEET = [
  { truck_id: "TRK-MH14-8821", carrier: "BlueDart Freight", driver_name: "Suresh Pawar" },
  { truck_id: "TRK-MH12-4490", carrier: "TCI Express", driver_name: "Mahesh Shinde" },
  { truck_id: "TRK-KA01-7732", carrier: "Delhivery Heavy", driver_name: "Prakash Gowda" },
];

export function WarehouseView() {
  const qc = useQueryClient();
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Truck assignment & dispatch confirmation modal state
  const [assignTarget, setAssignTarget] = useState<DispatchRow | null>(null);
  const [dispatchConfirmTarget, setDispatchConfirmTarget] = useState<DispatchRow | null>(null);
  const [selectedTruck, setSelectedTruck] = useState(TRUCK_FLEET[0].truck_id);
  const [carrier, setCarrier] = useState(TRUCK_FLEET[0].carrier);
  const [driverName, setDriverName] = useState(TRUCK_FLEET[0].driver_name);

  // Goods receipt state
  const [selectedPoId, setSelectedPoId] = useState("88888888-8888-4888-8888-888888888803");
  const [selectedBinId, setSelectedBinId] = useState("22222222-2222-4222-8222-222222222202");
  const [rcvQty, setRcvQty] = useState("2");
  const [rcvUom, setRcvUom] = useState("box");

  // Barcode scanner state
  const [barcodeInput, setBarcodeInput] = useState("8901001000011");
  const [scanResult, setScanResult] = useState<{ item?: { sku: string; name: string; on_hand_qty: string; base_uom: string } } | null>(null);

  // Stock adjustment state
  const [adjBatchId, setAdjBatchId] = useState("99999999-9999-4999-8999-999999999901");
  const [adjDelta, setAdjDelta] = useState("5");
  const [adjReason, setAdjReason] = useState("Cycle count variance");

  const { data: dispatches = [] } = useQuery<DispatchRow[]>({
    queryKey: ["dispatches"],
    queryFn: async () => (await (await fetch("/api/dispatches")).json()).data ?? [],
  });

  const { data: invData } = useQuery<{
    batches: BatchRow[];
    bins: Array<{ id: string; code: string; zone: string }>;
    ledger: Array<{ id: string; sku: string; batch_number: string | null; movement_type: string; qty_delta: string; reason: string; performed_by_name: string }>;
  }>({
    queryKey: ["inventory"],
    queryFn: async () => (await (await fetch("/api/inventory")).json()).data,
  });

  const { data: pos = [] } = useQuery<
    Array<{
      id: string;
      po_number: string;
      warehouse_id: string;
      status: string;
      lines: Array<{ id: string; sku: string; ordered_qty: string; uom: string; received_qty: string; base_qty: string }>;
    }>
  >({
    queryKey: ["purchase-orders"],
    queryFn: async () => (await (await fetch("/api/purchase-orders")).json()).data ?? [],
  });

  const dispatchAction = useMutation({
    mutationFn: async (vars: {
      id: string;
      action: "assign_transport" | "dispatch" | "deliver";
      carrier?: string;
      truck_id?: string;
      driver_name?: string;
    }) => {
      const res = await fetch(`/api/dispatches/${vars.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(vars),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error?.message || "Dispatch update failed");
      return json.data as DispatchRow;
    },
    onSuccess: (data, vars) => {
      setAssignTarget(null);
      setDispatchConfirmTarget(null);
      setFeedback({
        type: "ok",
        text:
          vars.action === "assign_transport"
            ? `Saved truck ${data.truck_id} (${data.driver_name}) on ${data.dispatch_number}`
            : `${data.dispatch_number} marked as ${data.status}`,
      });
      qc.invalidateQueries({ queryKey: ["dispatches"] });
      qc.invalidateQueries({ queryKey: ["inventory"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (err: Error) => {
      setAssignTarget(null);
      setDispatchConfirmTarget(null);
      setFeedback({ type: "err", text: err.message });
    },
  });

  const receiveGoods = useMutation({
    mutationFn: async () => {
      const po = pos.find((p) => p.id === selectedPoId);
      const line = po?.lines[0];
      if (!po || !line) throw new Error("Select an approved PO with open lines");
      const res = await fetch("/api/goods-receipts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          po_id: po.id,
          warehouse_id: po.warehouse_id,
          idempotency_key: `grn-${po.id}-${Date.now()}`,
          notes: "Received at Pune dock",
          lines: [
            {
              po_line_id: line.id,
              bin_id: selectedBinId,
              batch_number: `BAT-RCV-${Date.now().toString().slice(-5)}`,
              received_qty: Number(rcvQty),
              uom: rcvUom,
            },
          ],
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error?.message || "Goods receipt failed");
      return json.data;
    },
    onSuccess: (data) => {
      setFeedback({ type: "ok", text: `Goods receipt ${data.receipt_number} posted and queued for QC` });
      qc.invalidateQueries({ queryKey: ["inventory"] });
      qc.invalidateQueries({ queryKey: ["purchase-orders"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (err: Error) => setFeedback({ type: "err", text: err.message }),
  });

  const adjustStock = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          batch_id: adjBatchId,
          qty_delta: Number(adjDelta),
          reason: adjReason,
          idempotency_key: `adj-${Date.now()}`,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error?.message || "Stock adjustment failed");
      return json.data;
    },
    onSuccess: (data) => {
      setFeedback({ type: "ok", text: `Batch stock updated to ${data.on_hand_qty} (audit logged)` });
      qc.invalidateQueries({ queryKey: ["inventory"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (err: Error) => setFeedback({ type: "err", text: err.message }),
  });

  async function runBarcodeScan(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`/api/integrations?barcode=${encodeURIComponent(barcodeInput)}`);
    const json = await res.json();
    if (!json.ok) {
      setFeedback({ type: "err", text: json.error?.message || "Barcode not found" });
      setScanResult(null);
      return;
    }
    setScanResult(json.data);
  }

  const receivablePos = pos.filter((p) => ["approved", "acknowledged", "partially_received"].includes(p.status));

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

      {/* Outbound Dispatches & Truck Assignment */}
      <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-base font-medium text-[#171717]">Outbound dispatches & truck assignment</h2>
              <SectionHelp
                title="Outbound dispatches"
                what="Assign a carrier, truck, and driver to ready shipments, then confirm departure."
                why="Prevents unverified trucks from leaving and deducts finished stock atomically."
              />
            </div>
            <p className="mt-0.5 text-sm text-[#525252]">
              Assign a truck and driver, then dispatch finished goods from the warehouse
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-900/[0.08] text-xs text-[#737373]">
                <th className="py-2.5 pr-4 font-medium">Dispatch</th>
                <th className="py-2.5 pr-4 font-medium">Customer</th>
                <th className="py-2.5 pr-4 font-medium">Carrier & truck</th>
                <th className="py-2.5 pr-4 font-medium">Driver</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-900/[0.06]">
              {dispatches.map((d) => (
                <tr key={d.id}>
                  <td className="py-3 pr-4 font-mono text-xs text-[#171717]">{d.dispatch_number}</td>
                  <td className="py-3 pr-4">
                    <div className="font-medium text-[#171717]">{d.customer_name}</div>
                    <div className="text-xs text-[#737373]">{d.destination_address}</div>
                  </td>
                  <td className="py-3 pr-4">
                    {d.truck_id ? (
                      <div>
                        <div className="font-mono text-xs text-[#171717]">{d.truck_id}</div>
                        <div className="text-xs text-[#525252]">{d.carrier}</div>
                      </div>
                    ) : (
                      <span className="text-xs text-[#d97706]">Unassigned</span>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-sm text-[#525252]">{d.driver_name || "—"}</td>
                  <td className="py-3 pr-4">
                    <span className="rounded-md bg-neutral-100 px-2 py-0.5 text-xs text-[#525252]">
                      {d.status}
                    </span>
                  </td>
                  <td className="py-3 text-right space-x-2">
                    {d.status === "ready" && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setAssignTarget(d);
                            setSelectedTruck(d.truck_id || TRUCK_FLEET[0].truck_id);
                            setCarrier(d.carrier || TRUCK_FLEET[0].carrier);
                            setDriverName(d.driver_name || TRUCK_FLEET[0].driver_name);
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-900/15 bg-white px-3 text-xs font-medium text-[#171717] hover:bg-neutral-50"
                        >
                          <Truck className="h-3.5 w-3.5" strokeWidth={1.5} />
                          {d.truck_id ? "Change truck" : "Assign truck"}
                        </button>
                        <button
                          type="button"
                          disabled={!d.truck_id || dispatchAction.isPending}
                          onClick={() => setDispatchConfirmTarget(d)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0f766e] px-3 text-xs font-medium text-white hover:bg-[#115e59] disabled:opacity-40"
                        >
                          Mark dispatched
                        </button>
                      </>
                    )}
                    {d.status === "dispatched" && (
                      <button
                        type="button"
                        onClick={() => dispatchAction.mutate({ id: d.id, action: "deliver" })}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0f766e] px-3 text-xs font-medium text-white hover:bg-[#115e59]"
                      >
                        Confirm delivered
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Receive delivery + Barcode scanner + Stock adjustment */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-6">
          <div className="flex items-center gap-2">
            <PackageCheck className="h-4 w-4 text-[#0f766e]" strokeWidth={1.5} />
            <h2 className="text-base font-medium text-[#171717]">Receive delivery</h2>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              receiveGoods.mutate();
            }}
            className="mt-4 space-y-3"
          >
            <div>
              <label className="block text-xs font-medium text-[#525252]">Purchase order</label>
              <select
                value={selectedPoId}
                onChange={(e) => setSelectedPoId(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 bg-white px-2.5 text-sm"
              >
                {receivablePos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.po_number} ({p.lines[0]?.sku})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#525252]">Putaway bin</label>
              <select
                value={selectedBinId}
                onChange={(e) => setSelectedBinId(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 bg-white px-2.5 text-sm"
              >
                {(invData?.bins ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} · {b.zone}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-[#525252]">Received qty</label>
                <input
                  type="number"
                  min="1"
                  value={rcvQty}
                  onChange={(e) => setRcvQty(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 px-2.5 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525252]">Unit</label>
                <input
                  value={rcvUom}
                  onChange={(e) => setRcvUom(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 px-2.5 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={receiveGoods.isPending}
              className="h-9 w-full rounded-lg bg-[#0f766e] text-sm font-medium text-white hover:bg-[#115e59]"
            >
              {receiveGoods.isPending ? "Posting..." : "Post goods receipt"}
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-6">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[#0f766e]" strokeWidth={1.5} />
            <h2 className="text-base font-medium text-[#171717]">Barcode / QR lookup</h2>
          </div>
          <form onSubmit={runBarcodeScan} className="mt-4 space-y-3">
            <input
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder="Scan barcode or SKU"
              className="h-9 w-full rounded-lg border border-neutral-900/15 px-3 font-mono text-sm"
            />
            <button
              type="submit"
              className="h-9 w-full rounded-lg border border-neutral-900/15 bg-neutral-50 text-sm font-medium text-[#171717] hover:bg-neutral-100"
            >
              Look up item
            </button>
          </form>
          {scanResult?.item && (
            <div className="mt-4 rounded-lg bg-neutral-50 p-3 text-xs">
              <div className="font-mono font-medium text-[#171717]">{scanResult.item.sku}</div>
              <div className="mt-0.5 text-[#525252]">{scanResult.item.name}</div>
              <div className="mt-1 font-mono text-[#0f766e]">
                On hand: {scanResult.item.on_hand_qty} {scanResult.item.base_uom}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-6">
          <h2 className="text-base font-medium text-[#171717]">Auditable stock adjustment</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              adjustStock.mutate();
            }}
            className="mt-4 space-y-3"
          >
            <select
              value={adjBatchId}
              onChange={(e) => setAdjBatchId(e.target.value)}
              className="h-9 w-full rounded-lg border border-neutral-900/15 bg-white px-2.5 text-sm"
            >
              {(invData?.batches ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batch_number} · {b.sku} ({b.on_hand_qty} {b.base_uom})
                </option>
              ))}
            </select>
            <input
              type="number"
              value={adjDelta}
              onChange={(e) => setAdjDelta(e.target.value)}
              placeholder="Qty change (+/-)"
              className="h-9 w-full rounded-lg border border-neutral-900/15 px-3 text-sm tabular-nums"
            />
            <input
              required
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="Reason for audit log"
              className="h-9 w-full rounded-lg border border-neutral-900/15 px-3 text-sm"
            />
            <button
              type="submit"
              disabled={adjustStock.isPending}
              className="h-9 w-full rounded-lg border border-neutral-900/15 bg-neutral-50 text-sm font-medium text-[#171717] hover:bg-neutral-100"
            >
              Apply adjustment
            </button>
          </form>
        </div>
      </div>

      {/* Batch Traceability & Stock Ledger */}
      <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-6">
        <div className="flex items-center gap-1.5">
          <h2 className="text-base font-medium text-[#171717]">Batch traceability & stock ledger</h2>
          <SectionHelp
            title="Stock ledger"
            what="Shows live on-hand vs reserved batch quantities and recent inventory movements."
            why="Every receipt, issue, dispatch, and adjustment is recorded for full auditability."
          />
        </div>
        <div className="mt-4 grid gap-6 lg:grid-cols-2">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-900/[0.08] text-[#737373]">
                  <th className="py-2 pr-3 font-medium">Batch</th>
                  <th className="py-2 pr-3 font-medium">SKU</th>
                  <th className="py-2 pr-3 font-medium text-right">Free / On hand</th>
                  <th className="py-2 font-medium">QC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-900/[0.06]">
                {(invData?.batches ?? []).slice(0, 8).map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 pr-3 font-mono text-[#171717]">{b.batch_number}</td>
                    <td className="py-2 pr-3 font-mono text-[#525252]">{b.sku}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">
                      {Number(b.on_hand_qty) - Number(b.reserved_qty)} / {b.on_hand_qty} {b.base_uom}
                    </td>
                    <td className="py-2">
                      <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] text-[#525252]">
                        {b.quality_status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {(invData?.ledger ?? []).length === 0 ? (
              <div className="rounded-lg bg-neutral-50 p-3 text-xs text-[#737373]">
                No ledger movements recorded in this session yet
              </div>
            ) : (
              (invData?.ledger ?? []).slice(0, 8).map((l) => (
                <div key={l.id} className="flex items-center justify-between rounded-lg border border-neutral-900/[0.06] px-3 py-2 text-xs">
                  <div>
                    <span className="font-mono font-medium text-[#171717]">{l.sku}</span>
                    <span className="ml-2 text-[#525252]">{l.movement_type}</span>
                    <div className="text-[11px] text-[#737373]">{l.reason}</div>
                  </div>
                  <span className={`font-mono tabular-nums ${Number(l.qty_delta) < 0 ? "text-[#dc2626]" : "text-[#0f766e]"}`}>
                    {Number(l.qty_delta) > 0 ? `+${l.qty_delta}` : l.qty_delta}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Confirm Dispatch Modal */}
      <ConfirmModal
        open={Boolean(dispatchConfirmTarget)}
        title={`Confirm dispatch for ${dispatchConfirmTarget?.dispatch_number}`}
        description={`Ship order to ${dispatchConfirmTarget?.customer_name} via ${dispatchConfirmTarget?.truck_id} (${dispatchConfirmTarget?.driver_name}). This deducts inventory from your warehouse.`}
        confirmLabel="Confirm dispatch"
        busy={dispatchAction.isPending}
        onCancel={() => setDispatchConfirmTarget(null)}
        onConfirm={() =>
          dispatchConfirmTarget &&
          dispatchAction.mutate({ id: dispatchConfirmTarget.id, action: "dispatch" })
        }
      />

      {/* Assign Truck Modal */}
      <ConfirmModal
        open={Boolean(assignTarget)}
        title={`Assign truck for ${assignTarget?.dispatch_number}`}
        description={`Select a fleet vehicle or enter carrier and driver details for ${assignTarget?.customer_name}.`}
        confirmLabel="Save truck assignment"
        busy={dispatchAction.isPending}
        onCancel={() => setAssignTarget(null)}
        onConfirm={() =>
          assignTarget &&
          dispatchAction.mutate({
            id: assignTarget.id,
            action: "assign_transport",
            carrier,
            truck_id: selectedTruck,
            driver_name: driverName,
          })
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#525252]">Select fleet truck</label>
            <select
              value={selectedTruck}
              onChange={(e) => {
                const f = TRUCK_FLEET.find((t) => t.truck_id === e.target.value);
                setSelectedTruck(e.target.value);
                if (f) {
                  setCarrier(f.carrier);
                  setDriverName(f.driver_name);
                }
              }}
              className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 bg-white px-2.5 text-sm"
            >
              {TRUCK_FLEET.map((t) => (
                <option key={t.truck_id} value={t.truck_id}>
                  {t.truck_id} · {t.carrier} ({t.driver_name})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-[#525252]">Carrier</label>
              <input
                value={carrier}
                onChange={(e) => setCarrier(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 px-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#525252]">Driver name</label>
              <input
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 px-2.5 text-sm"
              />
            </div>
          </div>
        </div>
      </ConfirmModal>
    </div>
  );
}
