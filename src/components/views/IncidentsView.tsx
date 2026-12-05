"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";

const SCENARIOS = [
  { id: "competing_work_orders", label: "Competing work orders (Capstone)", summary: "Two work orders compete for limited SS316 bar stock" },
  { id: "stock_mismatch", label: "Physical vs ledger mismatch", summary: "Cycle count discrepancy below reserved quantity" },
  { id: "duplicate_receipt", label: "Duplicate goods receipt retry", summary: "Scanner retries GRN submission after timeout" },
  { id: "supplier_delay", label: "Supplier shipment delay", summary: "Inbound transit delay threatens safety stock" },
  { id: "incorrect_bom", label: "Incorrect BOM ratio", summary: "Outdated BOM revision missing scrap factor" },
  { id: "queue_backlog", label: "QC inspection backlog", summary: "Pending batches blocked from production & dispatch" },
] as const;

export function IncidentsView() {
  const [result, setResult] = useState<{
    title: string;
    root_cause: string;
    system_protection: string;
    remediation: string;
  } | null>(null);

  const runScenario = useMutation({
    mutationFn: async (scenario: string) => {
      const res = await fetch("/api/incidents", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scenario }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error?.message || "Simulation failed");
      return json.data;
    },
    onSuccess: (d) => setResult(d),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="lg:col-span-5 rounded-xl border border-neutral-900/[0.08] bg-white p-6">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-[#d97706]" strokeWidth={1.5} />
          <h2 className="text-base font-medium text-[#171717]">Incident drills</h2>
        </div>
        <p className="mt-0.5 text-sm text-[#525252]">
          Run controlled failure scenarios and inspect database safeguards
        </p>

        <div className="mt-4 space-y-2">
          {SCENARIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              disabled={runScenario.isPending}
              onClick={() => runScenario.mutate(s.id)}
              className="w-full rounded-lg border border-neutral-900/[0.08] p-3 text-left transition-colors hover:border-[#0f766e]/50 hover:bg-neutral-50"
            >
              <div className="text-sm font-medium text-[#171717]">{s.label}</div>
              <div className="mt-0.5 text-xs text-[#525252]">{s.summary}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="lg:col-span-7 rounded-xl border border-neutral-900/[0.08] bg-white p-6">
        <h2 className="text-base font-medium text-[#171717]">Incident report & root cause</h2>
        {!result ? (
          <div className="mt-6 rounded-lg bg-neutral-50 p-6 text-sm text-[#737373]">
            Select any scenario on the left to run a live check against the database
          </div>
        ) : (
          <div className="mt-4 space-y-4 text-sm">
            <div className="rounded-lg border border-neutral-900/[0.08] p-4">
              <div className="text-xs text-[#737373]">Scenario</div>
              <div className="mt-1 font-medium text-[#171717]">{result.title}</div>
            </div>
            <div className="rounded-lg border border-neutral-900/[0.08] p-4">
              <div className="text-xs text-[#737373]">Root cause</div>
              <div className="mt-1 text-[#525252]">{result.root_cause}</div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4">
              <div className="text-xs text-emerald-800">System protection</div>
              <div className="mt-1 text-emerald-950">{result.system_protection}</div>
            </div>
            <div className="rounded-lg border border-neutral-900/[0.08] p-4">
              <div className="text-xs text-[#737373]">Recommended remediation</div>
              <div className="mt-1 text-[#525252]">{result.remediation}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
