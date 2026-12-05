import { dbQuery } from "@/lib/db";
import { clearSessionCookie, getCurrentUser } from "@/lib/auth";
import { handleApiError, okResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";

export async function POST(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await getCurrentUser(req);
    if (user) {
      await dbQuery(`UPDATE sessions SET revoked_at = now() WHERE id = $1`, [user.session_id]);
    }
    await clearSessionCookie();
    return okResponse({ loggedOut: true }, 200, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
