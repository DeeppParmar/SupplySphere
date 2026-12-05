"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CreditCard, FileText } from "lucide-react";
import { ConfirmModal } from "@/components/ConfirmModal";
import { SectionHelp } from "@/components/SectionHelp";

interface BillingPo {
  id: string;
  po_number: string;
  supplier_name: string;
  status: string;
  total_amount_usd: string;
  billing_status: string;
  invoice_number: string | null;
  payment_reference: string | null;
}

interface BillingDispatch {
  id: string;
  dispatch_number: string;
  customer_name: string;
  status: string;
  total_value_usd: string;
  billing_status: string;
  invoice_number: string | null;
}

export function BillingFinanceView() {
  const qc = useQueryClient();
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [payTarget, setPayTarget] = useState<BillingPo | null>(null);
  const [payRef, setPayRef] = useState("NEFT-2026-88412");
  const [approveTarget, setApproveTarget] = useState<BillingPo | null>(null);
  const [invoiceDispatchTarget, setInvoiceDispatchTarget] = useState<BillingDispatch | null>(null);
  const [custInvoiceNo, setCustInvoiceNo] = useState("INV-CUST-8801");

  const { data: pos = [] } = useQuery<BillingPo[]>({
    queryKey: ["purchase-orders"],
    queryFn: async () => (await (await fetch("/api/purchase-orders")).json()).data ?? [],
  });

  const { data: dispatches = [] } = useQuery<BillingDispatch[]>({
    queryKey: ["dispatches"],
    queryFn: async () => (await (await fetch("/api/dispatches")).json()).data ?? [],
  });

  const { data: audits = [] } = useQuery<
    Array<{ id: string; actor_role: string; action: string; entity_type: string; reason: string; created_at: string }>
  >({
    queryKey: ["audit-logs"],
    queryFn: async () => (await (await fetch("/api/audit-logs")).json()).data ?? [],
  });

  const poMut = useMutation({
    mutationFn: async (vars: { id: string; action: "approve" | "mark_paid"; payment_reference?: string }) => {
      const res = await fetch(`/api/purchase-orders/${vars.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(vars),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error?.message || "Finance action failed");
      return json.data;
    },
    onSuccess: (data, vars) => {
      setPayTarget(null);
      setApproveTarget(null);
      setFeedback({
        type: "ok",
        text:
          vars.action === "mark_paid"
            ? `Payment confirmed for ${data.po_number} (Ref: ${data.payment_reference})`
            : `High-value order ${data.po_number} approved`,
      });
      qc.invalidateQueries({ queryKey: ["purchase-orders"] });
      qc.invalidateQueries({ queryKey: ["audit-logs"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (err: Error) => {
      setPayTarget(null);
      setApproveTarget(null);
      setFeedback({ type: "err", text: err.message });
    },
  });

  const invoiceDispatchMut = useMutation({
    mutationFn: async (vars: { id: string; invoice_number: string }) => {
      const res = await fetch(`/api/dispatches/${vars.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "invoice", invoice_number: vars.invoice_number }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error?.message || "Invoicing failed");
      return json.data;
    },
    onSuccess: (data) => {
      setInvoiceDispatchTarget(null);
      setFeedback({ type: "ok", text: `Customer invoice ${data.invoice_number} issued for ${data.dispatch_number}` });
      qc.invalidateQueries({ queryKey: ["dispatches"] });
      qc.invalidateQueries({ queryKey: ["audit-logs"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (err: Error) => {
      setInvoiceDispatchTarget(null);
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

      {/* Supplier Payable & High-Value Approvals */}
      <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-6">
        <div className="flex items-center gap-1.5">
          <h2 className="text-base font-medium text-[#171717]">Supplier bills & executive PO approvals</h2>
          <SectionHelp
            title="Billing & executive approvals"
            what="Approve high-value purchase orders (> $25k) and record supplier payment confirmations."
            why="Separates purchasing from payment sign-off and maintains a bank-referenced audit trail."
          />
        </div>
        <p className="mt-0.5 text-sm text-[#525252]">
          Approve purchase orders above $25,000 and confirm supplier invoice payments with bank references
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-900/[0.08] text-xs text-[#737373]">
                <th className="py-2.5 pr-4 font-medium">Order</th>
                <th className="py-2.5 pr-4 font-medium">Supplier</th>
                <th className="py-2.5 pr-4 font-medium text-right">Amount</th>
                <th className="py-2.5 pr-4 font-medium">Order status</th>
                <th className="py-2.5 pr-4 font-medium">Billing</th>
                <th className="py-2.5 font-medium text-right">Confirmation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-900/[0.06]">
              {pos.map((po) => (
                <tr key={po.id}>
                  <td className="py-3 pr-4 font-mono text-xs text-[#171717]">{po.po_number}</td>
                  <td className="py-3 pr-4 text-[#171717]">{po.supplier_name}</td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#171717]">
                    ${Number(po.total_amount_usd).toLocaleString()}
                  </td>
                  <td className="py-3 pr-4">
                    <span className="rounded-md bg-neutral-100 px-2 py-0.5 text-xs text-[#525252]">
                      {po.status.replace("_", " ")}
                    </span>
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs text-[#525252]">
                    {po.billing_status}
                    {po.invoice_number ? ` · ${po.invoice_number}` : ""}
                    {po.payment_reference ? ` · ${po.payment_reference}` : ""}
                  </td>
                  <td className="py-3 text-right space-x-2">
                    {po.status === "pending_approval" && (
                      <button
                        type="button"
                        onClick={() => setApproveTarget(po)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0f766e] px-3 text-xs font-medium text-white hover:bg-[#115e59]"
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Approve order
                      </button>
                    )}
                    {po.billing_status === "invoiced" && (
                      <button
                        type="button"
                        onClick={() => {
                          setPayTarget(po);
                          setPayRef(`NEFT-${Date.now().toString().slice(-6)}`);
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0f766e] px-3 text-xs font-medium text-white hover:bg-[#115e59]"
                      >
                        <CreditCard className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Confirm payment
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer Dispatch Invoicing */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-xl border border-neutral-900/[0.08] bg-white p-6">
          <h2 className="text-base font-medium text-[#171717]">Customer dispatch billing</h2>
          <p className="mt-0.5 text-sm text-[#525252]">Issue customer invoices for outbound shipments</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-900/[0.08] text-xs text-[#737373]">
                  <th className="py-2 pr-4 font-medium">Dispatch</th>
                  <th className="py-2 pr-4 font-medium">Customer</th>
                  <th className="py-2 pr-4 font-medium text-right">Value</th>
                  <th className="py-2 pr-4 font-medium">Invoice</th>
                  <th className="py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-900/[0.06]">
                {dispatches.map((d) => (
                  <tr key={d.id}>
                    <td className="py-3 pr-4 font-mono text-xs">{d.dispatch_number}</td>
                    <td className="py-3 pr-4">{d.customer_name}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      ${Number(d.total_value_usd).toLocaleString()}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-[#525252]">
                      {d.invoice_number || "Unbilled"}
                    </td>
                    <td className="py-3 text-right">
                      {d.billing_status === "unbilled" && (
                        <button
                          type="button"
                          onClick={() => {
                            setInvoiceDispatchTarget(d);
                            setCustInvoiceNo(`INV-CUST-${Math.floor(1000 + Math.random() * 9000)}`);
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-900/15 bg-white px-3 text-xs font-medium text-[#171717] hover:bg-neutral-50"
                        >
                          <FileText className="h-3.5 w-3.5" strokeWidth={1.5} />
                          Issue invoice
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-neutral-900/[0.08] bg-white p-6">
          <h2 className="text-base font-medium text-[#171717]">Recent audit trail</h2>
          <div className="mt-3 space-y-2.5 max-h-72 overflow-y-auto">
            {audits.length === 0 ? (
              <div className="text-sm text-[#737373]">No audit events recorded yet</div>
            ) : (
              audits.slice(0, 12).map((a) => (
                <div key={a.id} className="rounded-lg border border-neutral-900/[0.06] p-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-medium text-[#171717]">{a.action}</span>
                    <span className="text-[#737373]">{a.actor_role}</span>
                  </div>
                  <div className="mt-0.5 text-[#525252]">{a.reason}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Confirmations */}
      <ConfirmModal
        open={Boolean(approveTarget)}
        title={`Executive approval for ${approveTarget?.po_number}`}
        description={`Confirm approval for ${approveTarget?.supplier_name} ($${Number(approveTarget?.total_amount_usd ?? 0).toLocaleString()}).`}
        confirmLabel="Approve order"
        busy={poMut.isPending}
        onCancel={() => setApproveTarget(null)}
        onConfirm={() => approveTarget && poMut.mutate({ id: approveTarget.id, action: "approve" })}
      />

      <ConfirmModal
        open={Boolean(payTarget)}
        title={`Confirm payment for ${payTarget?.po_number}`}
        description={`Mark invoice ${payTarget?.invoice_number} ($${Number(payTarget?.total_amount_usd ?? 0).toLocaleString()}) as paid.`}
        confirmLabel="Confirm payment"
        busy={poMut.isPending}
        onCancel={() => setPayTarget(null)}
        onConfirm={() =>
          payTarget && poMut.mutate({ id: payTarget.id, action: "mark_paid", payment_reference: payRef })
        }
      >
        <div>
          <label className="block text-xs font-medium text-[#525252]">Bank / NEFT reference</label>
          <input
            value={payRef}
            onChange={(e) => setPayRef(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 px-3 font-mono text-sm"
          />
        </div>
      </ConfirmModal>

      <ConfirmModal
        open={Boolean(invoiceDispatchTarget)}
        title={`Issue customer invoice for ${invoiceDispatchTarget?.dispatch_number}`}
        description={`Bill ${invoiceDispatchTarget?.customer_name} for $${Number(invoiceDispatchTarget?.total_value_usd ?? 0).toLocaleString()}.`}
        confirmLabel="Issue invoice"
        busy={invoiceDispatchMut.isPending}
        onCancel={() => setInvoiceDispatchTarget(null)}
        onConfirm={() =>
          invoiceDispatchTarget &&
          invoiceDispatchMut.mutate({ id: invoiceDispatchTarget.id, invoice_number: custInvoiceNo })
        }
      >
        <div>
          <label className="block text-xs font-medium text-[#525252]">Customer invoice number</label>
          <input
            value={custInvoiceNo}
            onChange={(e) => setCustInvoiceNo(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-neutral-900/15 px-3 font-mono text-sm"
          />
        </div>
      </ConfirmModal>
    </div>
  );
}
