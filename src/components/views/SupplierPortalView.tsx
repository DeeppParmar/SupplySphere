"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, FileText } from "lucide-react";
import { ConfirmModal } from "@/components/ConfirmModal";

interface SupplierPo {
  id: string;
  po_number: string;
  warehouse_code: string;
  status: string;
  total_amount_usd: string;
  billing_status: string;
  invoice_number: string | null;
  expected_date: string | null;
}

export function SupplierPortalView() {
  const qc = useQueryClient();
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [invoicePo, setInvoicePo] = useState<SupplierPo | null>(null);
  const [invoiceNo, setInvoiceNo] = useState("");

  const { data: pos = [] } = useQuery<SupplierPo[]>({
    queryKey: ["purchase-orders"],
    queryFn: async () => (await (await fetch("/api/purchase-orders")).json()).data ?? [],
  });

  const { data: suppliers = [] } = useQuery<Array<{ code: string; name: string; reliability_score: string; on_time_rate: string; defect_rate: string }>>({
    queryKey: ["suppliers"],
    queryFn: async () => (await (await fetch("/api/suppliers")).json()).data ?? [],
  });

  const poMutation = useMutation({
    mutationFn: async (vars: { id: string; action: "acknowledge" | "submit_invoice"; invoice_number?: string }) => {
      const res = await fetch(`/api/purchase-orders/${vars.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: vars.action, invoice_number: vars.invoice_number }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error?.message || "Action failed");
      return json.data;
    },
    onSuccess: (data) => {
      setInvoicePo(null);
      setInvoiceNo("");
      setFeedback({ type: "ok", text: `Updated ${data.po_number} (${data.status} · ${data.billing_status})` });
      qc.invalidateQueries({ queryKey: ["purchase-orders"] });
    },
    onError: (err: Error) => {
      setInvoicePo(null);
      setFeedback({ type: "err", text: err.message });
    },
  });

  const sup = suppliers[0];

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

      {sup && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-5">
            <div className="text-xs text-[#737373]">Supplier account</div>
            <div className="mt-2 text-lg font-medium text-[#171717]">{sup.name}</div>
            <div className="mt-1 font-mono text-xs text-[#525252]">{sup.code} · Scoped portal</div>
          </div>
          <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-5">
            <div className="text-xs text-[#737373]">On-time delivery</div>
            <div className="mt-2 text-2xl font-medium tabular-nums text-[#171717]">{sup.on_time_rate}%</div>
            <div className="mt-1 text-xs text-[#525252]">Reliability score {sup.reliability_score}</div>
          </div>
          <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-5">
            <div className="text-xs text-[#737373]">Defect rate</div>
            <div className="mt-2 text-2xl font-medium tabular-nums text-[#171717]">{sup.defect_rate}%</div>
            <div className="mt-1 text-xs text-[#525252]">Rolling 90-day quality</div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-6">
        <h2 className="text-base font-medium text-[#171717]">Assigned purchase orders</h2>
        <p className="mt-0.5 text-sm text-[#525252]">
          You can only view and respond to purchase orders issued to your company
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-900/[0.08] text-xs text-[#737373]">
                <th className="py-2.5 pr-4 font-medium">Order</th>
                <th className="py-2.5 pr-4 font-medium">Plant</th>
                <th className="py-2.5 pr-4 font-medium text-right">Amount</th>
                <th className="py-2.5 pr-4 font-medium">Order status</th>
                <th className="py-2.5 pr-4 font-medium">Billing</th>
                <th className="py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-900/[0.06]">
              {pos.map((po) => (
                <tr key={po.id}>
                  <td className="py-3 pr-4 font-mono text-xs text-[#171717]">{po.po_number}</td>
                  <td className="py-3 pr-4 font-mono text-xs text-[#525252]">{po.warehouse_code}</td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#171717]">
                    ${Number(po.total_amount_usd).toLocaleString()}
                  </td>
                  <td className="py-3 pr-4">
                    <span className="rounded-md bg-neutral-100 px-2 py-0.5 text-xs text-[#525252]">
                      {po.status}
                    </span>
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs text-[#525252]">
                    {po.billing_status} {po.invoice_number ? `(${po.invoice_number})` : ""}
                  </td>
                  <td className="py-3 text-right space-x-2">
                    {po.status === "approved" && (
                      <button
                        type="button"
                        onClick={() => poMutation.mutate({ id: po.id, action: "acknowledge" })}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0f766e] px-3 text-xs font-medium text-white hover:bg-[#115e59]"
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Confirm order
                      </button>
                    )}
                    {po.billing_status === "unbilled" && po.status !== "pending_approval" && (
                      <button
                        type="button"
                        onClick={() => {
                          setInvoicePo(po);
                          setInvoiceNo(`INV-SUP-${Math.floor(1000 + Math.random() * 9000)}`);
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-neutral-900/15 bg-white px-3 text-xs font-medium text-[#171717] hover:bg-neutral-50"
                      >
                        <FileText className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Submit invoice
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(invoicePo)}
        title={`Submit invoice for ${invoicePo?.po_number}`}
        description={`Enter your invoice reference for $${Number(invoicePo?.total_amount_usd ?? 0).toLocaleString()}.`}
        confirmLabel="Submit invoice"
        busy={poMutation.isPending}
        onCancel={() => setInvoicePo(null)}
        onConfirm={() =>
          invoicePo &&
          poMutation.mutate({ id: invoicePo.id, action: "submit_invoice", invoice_number: invoiceNo })
        }
      >
        <input
          value={invoiceNo}
          onChange={(e) => setInvoiceNo(e.target.value)}
          placeholder="INV-2026-001"
          className="h-9 w-full rounded-lg border border-neutral-900/15 px-3 font-mono text-sm"
        />
      </ConfirmModal>
    </div>
  );
}
