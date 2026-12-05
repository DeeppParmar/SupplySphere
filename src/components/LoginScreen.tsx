"use client";

import { useState } from "react";
import { ArrowRight, Factory, ShieldCheck } from "lucide-react";

const DEMO_ACCOUNTS = [
  {
    email: "finance@supplysphere.io",
    name: "Neha Kapoor",
    role: "Finance Officer",
    scope: "All plants · Approvals > $25,000 · Billing & Audit",
  },
  {
    email: "procurement@supplysphere.io",
    name: "Ananya Deshmukh",
    role: "Procurement Officer",
    scope: "Suppliers · Purchase orders up to $25,000 · MRP",
  },
  {
    email: "warehouse@supplysphere.io",
    name: "Vikram Rathore",
    role: "Warehouse Operator",
    scope: "Pune Plant (WH-PUNE-01) · Receipts, Stock & Trucks",
  },
  {
    email: "planner@supplysphere.io",
    name: "Kavita Krishnan",
    role: "Production Planner",
    scope: "Pune Plant (WH-PUNE-01) · BOMs & Work orders",
  },
  {
    email: "quality@supplysphere.io",
    name: "Dr. Siddharth Rao",
    role: "Quality Inspector",
    scope: "Pune Plant (WH-PUNE-01) · Batch holds & QC",
  },
  {
    email: "supplier@bharatmetals.io",
    name: "Rajesh Kulkarni",
    role: "Supplier Portal",
    scope: "Bharat Precision Metals · Own POs & Invoices only",
  },
];

export function LoginScreen({ onSuccess }: { onSuccess: (user: unknown) => void }) {
  const [email, setEmail] = useState("finance@supplysphere.io");
  const [password, setPassword] = useState("SupplySphere@2026");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Unable to sign in");
        return;
      }
      onSuccess(json.data.user);
    } catch {
      setError("Network error while signing in");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#fafafa] px-6 py-12">
      <div className="mx-auto grid max-w-5xl gap-12 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0f766e] text-white">
              <Factory className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <span className="text-base font-semibold tracking-tight text-[#171717]">SupplySphere</span>
          </div>

          <h1 className="mt-6 text-3xl font-medium tracking-tight text-[#171717]">
            Manufacturing operations, organized by role
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#525252]">
            Sign in to open your dedicated workspace for purchasing, warehouse receipts, production runs, quality checks, or billing.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4 rounded-2xl border border-neutral-900/[0.08] bg-white p-6">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-[#171717]">
                Work email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-neutral-900/15 bg-white px-3 text-sm text-[#171717] focus:border-[#0f766e] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-[#171717]">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-neutral-900/15 bg-white px-3 text-sm text-[#171717] focus:border-[#0f766e] focus:outline-none"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-[#dc2626]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0f766e] text-sm font-medium text-white transition-colors hover:bg-[#115e59] disabled:opacity-50"
            >
              <span>{loading ? "Signing in..." : "Sign in"}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </form>
        </div>

        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-neutral-900/[0.08] bg-white p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-medium text-[#171717]">Role directory</h2>
                <p className="mt-1 text-sm text-[#525252]">
                  Select any role to prefill credentials and inspect its scoped workspace
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2.5 py-1 font-mono text-xs text-[#525252]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0f766e]" strokeWidth={1.5} />
                Server-enforced RBAC
              </span>
            </div>

            <div className="mt-4 divide-y divide-neutral-900/[0.06]">
              {DEMO_ACCOUNTS.map((acc) => {
                const selected = email === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword("SupplySphere@2026");
                    }}
                    className={`flex w-full items-center justify-between gap-4 px-3 py-3 text-left transition-colors rounded-lg ${
                      selected ? "bg-[#0f766e]/[0.06]" : "hover:bg-neutral-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-[#171717]">{acc.role}</span>
                        <span className="text-xs text-[#737373]">· {acc.name}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#525252]">{acc.scope}</p>
                    </div>
                    <span className="font-mono text-xs text-[#737373] shrink-0">{acc.email}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
