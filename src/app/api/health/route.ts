import { dbHealthCheck } from "@/lib/db";
import { newRequestId } from "@/lib/logger";
import { okResponse, errorResponse } from "@/lib/api-response";

export async function GET() {
  const requestId = newRequestId();
  try {
    const db = await dbHealthCheck();
    return okResponse(
      {
        status: "healthy",
        service: "supplysphere-api",
        database: db,
        timestamp: new Date().toISOString(),
      },
      200,
      requestId
    );
  } catch (err) {
    return errorResponse("UNHEALTHY", err instanceof Error ? err.message : "DB check failed", 503, requestId);
  }
}
