import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { handleApiError, okResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";

const ReceiveSchema = z.object({
  po_id: z.string().uuid(),
  warehouse_id: z.string().uuid(),
  idempotency_key: z.string().min(4).max(120),
  notes: z.string().optional().default(""),
  lines: z
    .array(
      z.object({
        po_line_id: z.string().uuid(),
        bin_id: z.string().uuid(),
        batch_number: z.string().min(3).max(60),
        received_qty: z.coerce.number().positive(),
        uom: z.string().min(1),
      })
    )
    .min(1),
});

export async function GET(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req, "inventory:read");
    const params: unknown[] = [];
    const where = user.warehouse_id ? "WHERE gr.warehouse_id = $1" : "";
    if (user.warehouse_id) params.push(user.warehouse_id);

    const rows = await dbQuery(
      `SELECT gr.*, po.po_number, w.code AS warehouse_code, u.full_name AS received_by_name
       FROM goods_receipts gr
       JOIN purchase_orders po ON po.id = gr.po_id
       JOIN warehouses w ON w.id = gr.warehouse_id
       JOIN users u ON u.id = gr.received_by
       ${where}
       ORDER BY gr.received_at DESC
       LIMIT 50`,
      params
    );
    return okResponse(rows, 200, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req, "receipt:write");
    const body = ReceiveSchema.parse(await req.json());

    const rows = await dbQuery<{ result: unknown }>(
      `SELECT public.rpc_receive_goods($1::uuid, $2::uuid, $3::uuid, $4::text, $5::text, $6::jsonb) AS result`,
      [body.po_id, body.warehouse_id, user.id, body.idempotency_key, body.notes, JSON.stringify(body.lines)]
    );
    return okResponse(rows[0].result, 201, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
