import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { handleApiError, okResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";

const CreateSupplierSchema = z.object({
  code: z.string().min(2).max(24),
  name: z.string().min(2).max(120),
  contact_name: z.string().min(2).max(80),
  contact_email: z.string().email(),
  phone: z.string().optional().default(""),
  country: z.string().min(2).default("India"),
  lead_time_days: z.coerce.number().int().min(1).max(120).default(7),
});

export async function GET(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req);
    if (user.role === "supplier") {
      const rows = await dbQuery(`SELECT * FROM suppliers WHERE id = $1`, [user.supplier_id]);
      return okResponse(rows, 200, requestId);
    }
    const rows = await dbQuery(
      `SELECT id, code, name, contact_name, contact_email, phone, country, lead_time_days,
              reliability_score, on_time_rate, defect_rate, status, created_at
       FROM suppliers ORDER BY code`
    );
    return okResponse(rows, 200, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req, "supplier:write");
    const body = CreateSupplierSchema.parse(await req.json());
    const rows = await dbQuery(
      `INSERT INTO suppliers (code, name, contact_name, contact_email, phone, country, lead_time_days)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, code, name, contact_name, contact_email, phone, country, lead_time_days, reliability_score, on_time_rate, defect_rate, status`,
      [body.code.toUpperCase(), body.name, body.contact_name, body.contact_email, body.phone, body.country, body.lead_time_days]
    );
    await dbQuery(
      `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, after_state, reason, request_id)
       VALUES ($1, $2, 'create_supplier', 'supplier', $3, $4, 'New supplier onboarded', $5)`,
      [user.id, user.role, String((rows[0] as { id: string }).id), JSON.stringify(rows[0]), requestId]
    );
    return okResponse(rows[0], 201, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
