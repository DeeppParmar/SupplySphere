"use client";

export interface StockChartRow {
  sku: string;
  name: string;
  category: string;
  base_uom: string;
  reorder_point: number;
  on_hand: number;
  reserved: number;
  available: number;
}

export function StockHealthChart({ rows }: { rows: StockChartRow[] }) {
  if (!rows.length) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-neutral-900/[0.08] bg-white p-6 text-sm text-[#737373]">
        No stock data available for this scope
      </div>
    );
  }

  const maxVal = Math.max(
    ...rows.map((r) => Math.max(r.on_hand, r.reorder_point)),
    100
  );

  return (
    <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h2 className="text-base font-medium text-[#171717]">Inventory health by item</h2>
          <p className="mt-1 text-sm text-[#525252]">
            Available stock vs reserved quantity and reorder threshold
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-[#525252]">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#0f766e]" />
            Available
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-neutral-400" />
            Reserved
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-0.5 bg-[#dc2626]" />
            Reorder point
          </span>
        </div>
      </div>

      <div className="mt-6 space-y-4">
        {rows.map((row) => {
          const availPct = Math.min(100, (row.available / maxVal) * 100);
          const resPct = Math.min(100 - availPct, (row.reserved / maxVal) * 100);
          const ropPct = Math.min(99, (row.reorder_point / maxVal) * 100);
          const lowStock = row.available < row.reorder_point;

          return (
            <div key={row.sku} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <div className="flex items-baseline gap-2.5 min-w-0">
                  <span className="font-mono text-xs text-[#525252] shrink-0">{row.sku}</span>
                  <span className="truncate font-medium text-[#171717]">{row.name}</span>
                </div>
                <div className="flex items-baseline gap-3 shrink-0 font-mono text-xs tabular-nums">
                  <span className={lowStock ? "text-[#dc2626] font-medium" : "text-[#171717]"}>
                    {row.available} {row.base_uom} free
                  </span>
                  <span className="text-[#737373]">
                    {row.reserved} res · ROP {row.reorder_point}
                  </span>
                </div>
              </div>

              <div className="relative h-3 w-full rounded bg-neutral-100">
                <div
                  className="absolute inset-y-0 left-0 rounded-l bg-[#0f766e] transition-[width] duration-300"
                  style={{ width: `${availPct}%` }}
                />
                {resPct > 0 && (
                  <div
                    className="absolute inset-y-0 bg-neutral-400 transition-[width] duration-300"
                    style={{ left: `${availPct}%`, width: `${resPct}%` }}
                  />
                )}
                <div
                  className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-[#dc2626]"
                  style={{ left: `${ropPct}%` }}
                  title={`Reorder point: ${row.reorder_point}`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
