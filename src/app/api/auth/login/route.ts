import { z } from "zod";
import { dbQuery } from "@/lib/db";
import { createSessionForUser, setSessionCookie, verifyScryptPassword } from "@/lib/auth";
import { handleApiError, okResponse, errorResponse } from "@/lib/api-response";
import { logEvent, newRequestId } from "@/lib/logger";
import { ROLE_HIERARCHY, UserRole } from "@/lib/rbac";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export async function POST(req: Request) {
  const requestId = newRequestId();
  try {
    const body = LoginSchema.parse(await req.json());
    const rows = await dbQuery<{
      id: string;
      email: string;
      password_hash: string;
      full_name: string;
      role: UserRole;
      department: string;
      warehouse_id: string | null;
      supplier_id: string | null;
      approval_limit_usd: string;
      is_active: boolean;
    }>(
      `SELECT id, email, password_hash, full_name, role, department, warehouse_id, supplier_id, approval_limit_usd, is_active
       FROM users WHERE lower(email) = lower($1)`,
      [body.email]
    );

    const user = rows[0];
    if (!user || !user.is_active || !verifyScryptPassword(body.password, user.password_hash)) {
      logEvent({ level: "warn", event: "auth.login_failed", requestId, detail: { email: body.email } });
      return errorResponse("INVALID_CREDENTIALS", "Invalid email or password", 401, requestId);
    }

    const { token } = await createSessionForUser(user.id);
    await setSessionCookie(token);

    logEvent({
      level: "info",
      event: "auth.login_success",
      requestId,
      actorId: user.id,
      actorRole: user.role,
    });

    return okResponse(
      {
        token,
        user: {
          id: user.id,
          email: user.email,
          full_name: user.full_name,
          role: user.role,
          department: user.department,
          warehouse_id: user.warehouse_id,
          supplier_id: user.supplier_id,
          approval_limit_usd: Number(user.approval_limit_usd),
          roleMeta: ROLE_HIERARCHY[user.role],
        },
      },
      200,
      requestId
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
