import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { handleApiError, okResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";

const CreatePoSchema = z.object({
  supplier_id: z.string().uuid(),
  warehouse_id: z.string().uuid(),
  expected_date: z.string().optional(),
  notes: z.string().optional().default(""),
  lines: z
    .array(
      z.object({
        item_id: z.string().uuid(),
        ordered_qty: z.coerce.number().positive(),
        uom: z.string().min(1),
        unit_price_usd: z.coerce.number().nonnegative(),
      })
    )
    .min(1),
});

export async function GET(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req);
    const params: unknown[] = [];
    let where = "";
    if (user.role === "supplier") {
      where = "WHERE po.supplier_id = $1";
      params.push(user.supplier_id);
    } else if (user.warehouse_id) {
      where = "WHERE po.warehouse_id = $1";
      params.push(user.warehouse_id);
    }

    const pos = await dbQuery<{ id: string }>(
      `SELECT po.*, s.name AS supplier_name, s.code AS supplier_code,
              w.code AS warehouse_code, w.name AS warehouse_name
       FROM purchase_orders po
       JOIN suppliers s ON s.id = po.supplier_id
       JOIN warehouses w ON w.id = po.warehouse_id
       ${where}
       ORDER BY po.created_at DESC`,
      params
    );

    const poIds = pos.map((p) => p.id);
    const lines = poIds.length
      ? await dbQuery<{ po_id: string }>(
          `SELECT pol.*, i.sku, i.name AS item_name, i.base_uom
           FROM purchase_order_lines pol
           JOIN items i ON i.id = pol.item_id
           WHERE pol.po_id = ANY($1::uuid[])`,
          [poIds]
        )
      : [];

    const byPo = new Map<string, unknown[]>();
    for (const l of lines) {
      const list = byPo.get(l.po_id) ?? [];
      list.push(l);
      byPo.set(l.po_id, list);
    }

    return okResponse(
      pos.map((p) => ({ ...p, lines: byPo.get(p.id) ?? [] })),
      200,
      requestId
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req, "po:write");
    const body = CreatePoSchema.parse(await req.json());
    const poNumber = `PO-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    let total = 0;
    const computedLines = [];
    for (const line of body.lines) {
      const [item] = await dbQuery<{ id: string; base_uom: string }>(
        `SELECT id, base_uom FROM items WHERE id = $1`,
        [line.item_id]
      );
      if (!item) throw new Error("ITEM_NOT_FOUND");
      let factor = 1;
      if (line.uom !== item.base_uom) {
        const [conv] = await dbQuery<{ factor: string }>(
          `SELECT factor FROM unit_conversions WHERE item_id = $1 AND from_uom = $2 AND to_uom = $3`,
          [item.id, line.uom, item.base_uom]
        );
        if (!conv) throw new Error(`UNIT_CONVERSION_MISSING:${line.uom}->${item.base_uom}`);
        factor = Number(conv.factor);
      }
      const lineTotal = Number((line.ordered_qty * line.unit_price_usd).toFixed(2));
      total += lineTotal;
      computedLines.push({
        ...line,
        base_qty: Number((line.ordered_qty * factor).toFixed(3)),
        line_total_usd: lineTotal,
      });
    }

    const [po] = await dbQuery<{ id: string }>(
      `INSERT INTO purchase_orders (po_number, supplier_id, warehouse_id, created_by, status, total_amount_usd, expected_date, notes)
       VALUES ($1, $2, $3, $4, 'pending_approval', $5, $6, $7)
       RETURNING *`,
      [poNumber, body.supplier_id, body.warehouse_id, user.id, total, body.expected_date || null, body.notes]
    );

    for (const l of computedLines) {
      await dbQuery(
        `INSERT INTO purchase_order_lines (po_id, item_id, ordered_qty, uom, base_qty, unit_price_usd, line_total_usd)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [po.id, l.item_id, l.ordered_qty, l.uom, l.base_qty, l.unit_price_usd, l.line_total_usd]
      );
    }

    await dbQuery(
      `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, after_state, reason, request_id)
       VALUES ($1, $2, 'create_po', 'purchase_order', $3, $4, 'PO created and submitted for approval', $5)`,
      [user.id, user.role, po.id, JSON.stringify({ po_number: poNumber, total_amount_usd: total }), requestId]
    );

    return okResponse(po, 201, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
