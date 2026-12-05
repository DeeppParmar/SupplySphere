import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { handleApiError, okResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";

export async function GET(req: Request) {
  const requestId = newRequestId();
  try {
    await requireAuth(req, "audit:read");
    const rows = await dbQuery(
      `SELECT al.*, u.full_name AS actor_name, u.email AS actor_email
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_id
       ORDER BY al.created_at DESC
       LIMIT 60`
    );
    return okResponse(rows, 200, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
