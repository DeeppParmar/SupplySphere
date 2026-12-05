import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { handleApiError, okResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";

const CreateBomSchema = z.object({
  finished_item_id: z.string().uuid(),
  version: z.string().min(2).max(20),
  name: z.string().min(3).max(120),
  yield_qty: z.coerce.number().positive().default(1),
  lines: z
    .array(
      z.object({
        component_item_id: z.string().uuid(),
        qty_per_unit: z.coerce.number().positive(),
        uom: z.string().min(1),
        scrap_factor_pct: z.coerce.number().min(0).max(50).default(0),
      })
    )
    .min(1),
});

export async function GET(req: Request) {
  const requestId = newRequestId();
  try {
    await requireAuth(req);
    const headers = await dbQuery<{ id: string }>(
      `SELECT bh.*, i.sku AS finished_sku, i.name AS finished_name
       FROM bom_headers bh
       JOIN items i ON i.id = bh.finished_item_id
       ORDER BY i.sku, bh.version`
    );
    const lines = await dbQuery<{ bom_id: string }>(
      `SELECT bl.*, i.sku AS component_sku, i.name AS component_name, i.unit_cost_usd
       FROM bom_lines bl
       JOIN items i ON i.id = bl.component_item_id`
    );
    const byBom = new Map<string, unknown[]>();
    for (const l of lines) {
      const arr = byBom.get(l.bom_id) ?? [];
      arr.push(l);
      byBom.set(l.bom_id, arr);
    }
    return okResponse(headers.map((h) => ({ ...h, lines: byBom.get(h.id) ?? [] })), 200, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req, "bom:write");
    const body = CreateBomSchema.parse(await req.json());
    const [header] = await dbQuery<{ id: string }>(
      `INSERT INTO bom_headers (finished_item_id, version, name, yield_qty, created_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [body.finished_item_id, body.version, body.name, body.yield_qty, user.id]
    );
    for (const l of body.lines) {
      await dbQuery(
        `INSERT INTO bom_lines (bom_id, component_item_id, qty_per_unit, uom, scrap_factor_pct)
         VALUES ($1, $2, $3, $4, $5)`,
        [header.id, l.component_item_id, l.qty_per_unit, l.uom, l.scrap_factor_pct]
      );
    }
    return okResponse(header, 201, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
