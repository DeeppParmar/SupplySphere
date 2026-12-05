import { getCurrentUser } from "@/lib/auth";
import { handleApiError, okResponse, errorResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";
import { ROLE_HIERARCHY } from "@/lib/rbac";

export async function GET(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await getCurrentUser(req);
    if (!user) {
      return errorResponse("UNAUTHORIZED", "Not signed in", 401, requestId);
    }
    return okResponse(
      {
        ...user,
        roleMeta: ROLE_HIERARCHY[user.role],
      },
      200,
      requestId
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
