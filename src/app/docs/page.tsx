export default function ApiDocsPage() {
  const endpoints = [
    { method: "GET", path: "/api/health", desc: "Liveness & PostgreSQL readiness check" },
    { method: "POST", path: "/api/auth/login", desc: "Authenticate user and issue HTTP-only session cookie" },
    { method: "POST", path: "/api/auth/logout", desc: "Revoke active session and clear cookie" },
    { method: "GET", path: "/api/overview", desc: "Role-scoped KPIs and stock health chart data" },
    { method: "GET / POST", path: "/api/suppliers", desc: "List or onboard suppliers" },
    { method: "GET / POST", path: "/api/purchase-orders", desc: "List or create purchase orders with unit conversion" },
    { method: "PATCH", path: "/api/purchase-orders/{id}", desc: "Approve (limit-enforced), acknowledge, invoice, or mark paid" },
    { method: "GET / POST", path: "/api/goods-receipts", desc: "Atomic goods receipt with idempotency_key & QC queueing" },
    { method: "GET / POST", path: "/api/inventory", desc: "Batches, bins, stock ledger, and auditable stock adjustment" },
    { method: "GET / POST", path: "/api/boms", desc: "Bill of materials headers & component lines" },
    { method: "GET / POST", path: "/api/work-orders", desc: "Create or list manufacturing work orders" },
    { method: "PATCH", path: "/api/work-orders/{id}", desc: "Atomic FIFO material reservation, start, and production output" },
    { method: "GET / PATCH", path: "/api/quality", desc: "Quality inspections and Pass / Hold / Fail batch disposition" },
    { method: "GET / POST", path: "/api/dispatches", desc: "Create outbound dispatch from passed finished-goods batches" },
    { method: "PATCH", path: "/api/dispatches/{id}", desc: "Assign truck/driver, mark dispatched, deliver, or issue invoice" },
    { method: "GET / POST", path: "/api/integrations", desc: "Barcode/QR lookup, EDI-846 CSV export, CSV import, supplier HMAC webhook" },
    { method: "POST", path: "/api/incidents", desc: "Run controlled incident drills including competing work orders" },
    { method: "GET / POST", path: "/api/py/mrp/plan", desc: "Python FastAPI MRP explosion, shortage & capacity planning" },
    { method: "POST", path: "/api/py/analytics/operations", desc: "Python FastAPI supplier scoring, inventory aging & yield" },
  ];

  return (
    <div className="min-h-screen bg-[#fafafa] px-6 py-10 text-[#171717]">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-medium tracking-tight">SupplySphere API reference</h1>
            <p className="mt-1 text-sm text-[#525252]">
              OpenAPI 3.0 specification and Postman collection contracts
            </p>
          </div>
          <a
            href="/"
            className="inline-flex h-9 items-center rounded-lg border border-neutral-900/15 bg-white px-4 text-sm font-medium hover:bg-neutral-50"
          >
            Back to app
          </a>
        </div>

        <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-6">
          <div className="divide-y divide-neutral-900/[0.06]">
            {endpoints.map((ep) => (
              <div key={ep.path} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="w-24 shrink-0 font-mono text-xs font-medium text-[#0f766e]">
                    {ep.method}
                  </span>
                  <span className="font-mono text-xs text-[#171717]">{ep.path}</span>
                </div>
                <span className="text-xs text-[#525252]">{ep.desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
