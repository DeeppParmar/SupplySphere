"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, PauseCircle, XCircle } from "lucide-react";
import { ConfirmModal } from "@/components/ConfirmModal";
import { SectionHelp } from "@/components/SectionHelp";

interface InspectionRow {
  id: string;
  inspection_number: string;
  target_type: string;
  batch_number: string;
  sku: string;
  item_name: string;
  on_hand_qty: string;
  result: string;
  defect_code: string;
  notes: string;
  inspector_name: string | null;
}

export function QualityView() {
  const qc = useQueryClient();
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [defectCode, setDefectCode] = useState("TORQUE_DRIFT");
  const [notes, setNotes] = useState("");
  const [holdTarget, setHoldTarget] = useState<{ row: InspectionRow; result: "hold" | "failed" } | null>(null);

  const { data: inspections = [] } = useQuery<InspectionRow[]>({
    queryKey: ["quality"],
    queryFn: async () => (await (await fetch("/api/quality")).json()).data ?? [],
  });

  const decide = useMutation({
    mutationFn: async (vars: { inspection_id: string; result: "passed" | "hold" | "failed" }) => {
      const res = await fetch("/api/quality", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          inspection_id: vars.inspection_id,
          result: vars.result,
          defect_code: vars.result === "passed" ? "" : defectCode,
          notes: notes || `Marked ${vars.result} by Quality Assurance`,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error?.message || "Failed to update inspection");
      return json.data;
    },
    onSuccess: (data) => {
      setHoldTarget(null);
      setFeedback({ type: "ok", text: `Inspection ${data.inspection_number} updated to '${data.result}'` });
      setNotes("");
      qc.invalidateQueries({ queryKey: ["quality"] });
      qc.invalidateQueries({ queryKey: ["inventory"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
    },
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

      <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-base font-medium text-[#171717]">Quality inspection queue</h2>
              <SectionHelp
                title="Quality assurance"
                what="Inspect incoming materials and finished goods before releasing them for use."
                why="Batches on hold or failed are blocked from production and customer dispatch."
              />
            </div>
            <p className="mt-0.5 text-sm text-[#525252]">
              Only passed batches can be reserved for production or dispatched to customers
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              value={defectCode}
              onChange={(e) => setDefectCode(e.target.value)}
              placeholder="Defect code (if hold/fail)"
              className="h-9 rounded-lg border border-neutral-900/15 px-3 font-mono text-xs"
            />
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Inspector note"
              className="h-9 rounded-lg border border-neutral-900/15 px-3 text-sm"
            />
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-900/[0.08] text-xs text-[#737373]">
                <th className="py-2.5 pr-4 font-medium">Inspection</th>
                <th className="py-2.5 pr-4 font-medium">Batch & item</th>
                <th className="py-2.5 pr-4 font-medium text-right">Qty</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 pr-4 font-medium">Notes</th>
                <th className="py-2.5 font-medium text-right">Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-900/[0.06]">
              {inspections.map((q) => (
                <tr key={q.id}>
                  <td className="py-3 pr-4">
                    <div className="font-mono text-xs text-[#171717]">{q.inspection_number}</div>
                    <div className="text-xs text-[#737373]">{q.target_type.replace("_", " ")}</div>
                  </td>
                  <td className="py-3 pr-4">
                    <div className="font-mono text-xs text-[#171717]">{q.batch_number}</div>
                    <div className="text-xs text-[#525252]">
                      {q.sku} · {q.item_name}
                    </div>
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#171717]">
                    {q.on_hand_qty}
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={`inline-flex rounded-md px-2 py-0.5 text-xs ${
                        q.result === "passed"
                          ? "bg-emerald-50 text-emerald-800"
                          : q.result === "hold"
                            ? "bg-amber-50 text-amber-800"
                            : q.result === "failed"
                              ? "bg-red-50 text-[#dc2626]"
                              : "bg-neutral-100 text-[#525252]"
                      }`}
                    >
                      {q.result}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-xs text-[#525252]">{q.notes || "—"}</td>
                  <td className="py-3 text-right space-x-1.5">
                    <button
                      type="button"
                      onClick={() => decide.mutate({ inspection_id: q.id, result: "passed" })}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0f766e] px-2.5 text-xs font-medium text-white hover:bg-[#115e59]"
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Pass
                    </button>
                    <button
                      type="button"
                      onClick={() => setHoldTarget({ row: q, result: "hold" })}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-neutral-900/15 bg-white px-2.5 text-xs font-medium text-[#171717] hover:bg-neutral-50"
                    >
                      <PauseCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Hold
                    </button>
                    <button
                      type="button"
                      onClick={() => setHoldTarget({ row: q, result: "failed" })}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-medium text-[#dc2626] hover:bg-red-50"
                    >
                      <XCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Fail
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <ConfirmModal
        open={Boolean(holdTarget)}
        title={`Mark ${holdTarget?.row.batch_number} as ${holdTarget?.result}`}
        description={`Quarantine ${holdTarget?.row.sku} (${holdTarget?.row.on_hand_qty} units) so it cannot be reserved or dispatched.`}
        confirmLabel={`Confirm ${holdTarget?.result}`}
        tone="danger"
        busy={decide.isPending}
        onCancel={() => setHoldTarget(null)}
        onConfirm={() =>
          holdTarget && decide.mutate({ inspection_id: holdTarget.row.id, result: holdTarget.result })
        }
      />
    </div>
  );
}
