"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Lock, Plus, Upload } from "lucide-react";
import { ConfirmModal } from "@/components/ConfirmModal";
import { SectionHelp } from "@/components/SectionHelp";

interface PoRow {
  id: string;
  po_number: string;
  supplier_name: string;
  warehouse_code: string;
  status: string;
  total_amount_usd: string;
  billing_status: string;
  notes: string;
}

export function ProcurementView({ approvalLimit }: { approvalLimit: number }) {
  const qc = useQueryClient();
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [confirmPo, setConfirmPo] = useState<PoRow | null>(null);

  // New PO form state
  const [supplierId, setSupplierId] = useState("33333333-3333-4333-8333-333333333301");
  const [warehouseId, setWarehouseId] = useState("11111111-1111-4111-8111-111111111101");
  const [itemId, setItemId] = useState("55555555-5555-4555-8555-555555555501");
  const [qty, setQty] = useState("100");
  const [uom, setUom] = useState("kg");
  const [unitPrice, setUnitPrice] = useState("14.50");
  const [notes, setNotes] = useState("");

  // New Supplier form state
  const [supCode, setSupCode] = useState("");
  const [supName, setSupName] = useState("");
  const [supContact, setSupContact] = useState("");
  const [supEmail, setSupEmail] = useState("");

  // CSV/EDI import state
  const [csvText, setCsvText] = useState("SKU,Qty\nRM-SS316-BAR,200\nRM-VITON-SEAL,400");

  const { data: pos = [] } = useQuery<PoRow[]>({
    queryKey: ["purchase-orders"],
    queryFn: async () => (await (await fetch("/api/purchase-orders")).json()).data ?? [],
  });

  const { data: suppliers = [] } = useQuery<Array<{ id: string; code: string; name: string; reliability_score: string; lead_time_days: number }>>({
    queryKey: ["suppliers"],
    queryFn: async () => (await (await fetch("/api/suppliers")).json()).data ?? [],
  });

  const { data: invData } = useQuery<{ items: Array<{ id: string; sku: string; name: string; base_uom: string; unit_cost_usd: string }> }>({
    queryKey: ["inventory"],
    queryFn: async () => (await (await fetch("/api/inventory")).json()).data,
  });

  const createPo = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/purchase-orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          supplier_id: supplierId,
          warehouse_id: warehouseId,
          notes,
          lines: [{ item_id: itemId, ordered_qty: Number(qty), uom, unit_price_usd: Number(unitPrice) }],
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error?.message || "Could not create PO");
      return json.data;
    },
    onSuccess: (data) => {
      setFeedback({ type: "ok", text: `Purchase order ${data.po_number} created and submitted for approval` });
      setNotes("");
      qc.invalidateQueries({ queryKey: ["purchase-orders"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (err: Error) => setFeedback({ type: "err", text: err.message }),
  });

  const approvePo = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/purchase-orders/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "approve" }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error?.message || "Approval failed");
      return json.data;
    },
    onSuccess: (data) => {
      setConfirmPo(null);
      setFeedback({ type: "ok", text: `${data.po_number} approved and sent to supplier` });
      qc.invalidateQueries({ queryKey: ["purchase-orders"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (err: Error) => {
      setConfirmPo(null);
      setFeedback({ type: "err", text: err.message });
    },
  });

  const addSupplier = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/suppliers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: supCode, name: supName, contact_name: supContact, contact_email: supEmail }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error?.message || "Failed to add supplier");
      return json.data;
    },
    onSuccess: (data) => {
      setFeedback({ type: "ok", text: `Supplier ${data.code} (${data.name}) added` });
      setSupCode("");
      setSupName("");
      setSupContact("");
      setSupEmail("");
      qc.invalidateQueries({ queryKey: ["suppliers"] });
    },
    onError: (err: Error) => setFeedback({ type: "err", text: err.message }),
  });

  const importCsv = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/integrations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "csv_import",
          idempotency_key: `csv-${Date.now()}`,
          csv_text: csvText,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error?.message || "CSV validation failed");
      return json.data;
    },
    onSuccess: (data) => setFeedback({ type: "ok", text: `Validated and imported ${data.imported_rows} EDI/CSV rows` }),
    onError: (err: Error) => setFeedback({ type: "err", text: err.message }),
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
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-base font-medium text-[#171717]">Purchase orders</h2>
                <SectionHelp
                  title="Procurement approvals"
                  what="Create supplier replenishment orders and approve orders up to your role limit."
                  why="Orders above $25,000 automatically lock and escalate to the Finance Officer."
                />
              </div>
              <p className="mt-0.5 text-sm text-[#525252]">
                Your approval limit is <span className="font-mono">${approvalLimit.toLocaleString()}</span>. Higher orders escalate to Finance
              </p>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-900/[0.08] text-xs text-[#737373]">
                  <th className="py-2.5 pr-4 font-medium">Order</th>
                  <th className="py-2.5 pr-4 font-medium">Supplier</th>
                  <th className="py-2.5 pr-4 font-medium">Plant</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Amount</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-900/[0.06]">
                {pos.map((po) => {
                  const amt = Number(po.total_amount_usd);
                  const overLimit = amt > approvalLimit;
                  return (
                    <tr key={po.id}>
                      <td className="py-3 pr-4 font-mono text-xs text-[#171717]">{po.po_number}</td>
                      <td className="py-3 pr-4 text-[#171717]">{po.supplier_name}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-[#525252]">{po.warehouse_code}</td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#171717]">
                        ${amt.toLocaleString()}
                      </td>
                      <td className="py-3 pr-4">
                        <span className="inline-flex rounded-md bg-neutral-100 px-2 py-0.5 text-xs text-[#525252]">
                          {po.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        {po.status === "pending_approval" ? (
                          overLimit ? (
                            <span className="inline-flex items-center gap-1 text-xs text-[#d97706]">
                              <Lock className="h-3.5 w-3.5" strokeWidth={1.5} />
                              Requires Finance
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmPo(po)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0f766e] px-3 text-xs font-medium text-white hover:bg-[#115e59]"
                            >
                              <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                              Approve
                            </button>
                          )
                        ) : (
                          <span className="text-xs text-[#737373]">{po.billing_status}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl border border-neutral-900/[0.08] bg-white p-6">
          <h2 className="text-base font-medium text-[#171717]">Create purchase order</h2>
          <p className="mt-0.5 text-sm text-[#525252]">Submit a new replenishment order</p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              createPo.mutate();
            }}
            className="mt-4 space-y-3"
          >
            <div>
              <label className="block text-xs font-medium text-[#525252]">Supplier</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 bg-white px-2.5 text-sm"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#525252]">Item</label>
              <select
                value={itemId}
                onChange={(e) => {
                  const found = invData?.items.find((i) => i.id === e.target.value);
                  setItemId(e.target.value);
                  if (found) {
                    setUom(found.base_uom);
                    setUnitPrice(found.unit_cost_usd);
                  }
                }}
                className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 bg-white px-2.5 text-sm"
              >
                {(invData?.items ?? []).map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.sku} · {it.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium text-[#525252]">Qty</label>
                <input
                  type="number"
                  min="1"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 px-2.5 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525252]">Unit</label>
                <input
                  value={uom}
                  onChange={(e) => setUom(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 px-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525252]">Price ($)</label>
                <input
                  type="number"
                  step="0.01"
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 px-2.5 text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#525252]">Destination warehouse</label>
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 bg-white px-2.5 text-sm"
              >
                <option value="11111111-1111-4111-8111-111111111101">WH-PUNE-01 · Pune Main</option>
                <option value="11111111-1111-4111-8111-111111111102">WH-BLR-02 · Bengaluru Hub</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#525252]">Notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Delivery instructions"
                className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 px-2.5 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={createPo.isPending}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#0f766e] text-sm font-medium text-white hover:bg-[#115e59] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" strokeWidth={1.5} />
              {createPo.isPending ? "Creating..." : "Create purchase order"}
            </button>
          </form>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-6">
          <h2 className="text-base font-medium text-[#171717]">Onboard supplier</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addSupplier.mutate();
            }}
            className="mt-4 grid gap-3 sm:grid-cols-2"
          >
            <input
              required
              placeholder="Code (e.g. SUP-004)"
              value={supCode}
              onChange={(e) => setSupCode(e.target.value)}
              className="h-9 rounded-lg border border-neutral-900/15 px-3 text-sm"
            />
            <input
              required
              placeholder="Company name"
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              className="h-9 rounded-lg border border-neutral-900/15 px-3 text-sm"
            />
            <input
              required
              placeholder="Contact person"
              value={supContact}
              onChange={(e) => setSupContact(e.target.value)}
              className="h-9 rounded-lg border border-neutral-900/15 px-3 text-sm"
            />
            <input
              required
              type="email"
              placeholder="Contact email"
              value={supEmail}
              onChange={(e) => setSupEmail(e.target.value)}
              className="h-9 rounded-lg border border-neutral-900/15 px-3 text-sm"
            />
            <button
              type="submit"
              disabled={addSupplier.isPending}
              className="sm:col-span-2 h-9 rounded-lg border border-neutral-900/15 bg-neutral-50 text-sm font-medium text-[#171717] hover:bg-neutral-100"
            >
              Add supplier
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-6">
          <h2 className="text-base font-medium text-[#171717]">CSV / EDI purchase forecast import</h2>
          <textarea
            rows={3}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="mt-3 w-full rounded-lg border border-neutral-900/15 p-2.5 font-mono text-xs"
          />
          <button
            type="button"
            onClick={() => importCsv.mutate()}
            disabled={importCsv.isPending}
            className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-900/15 bg-white px-4 text-sm font-medium text-[#171717] hover:bg-neutral-100"
          >
            <Upload className="h-4 w-4" strokeWidth={1.5} />
            Validate & import CSV
          </button>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(confirmPo)}
        title={`Approve ${confirmPo?.po_number}`}
        description={`Confirm approval for ${confirmPo?.supplier_name} totaling $${Number(confirmPo?.total_amount_usd ?? 0).toLocaleString()}.`}
        confirmLabel="Approve purchase order"
        busy={approvePo.isPending}
        onCancel={() => setConfirmPo(null)}
        onConfirm={() => confirmPo && approvePo.mutate(confirmPo.id)}
      />
    </div>
  );
}
