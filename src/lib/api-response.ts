import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "./auth";
import { newRequestId } from "./logger";

export interface ApiEnvelope<T = unknown> {
  ok: boolean;
  data: T | null;
  error: { code: string; message: string; details?: unknown } | null;
  requestId: string;
  pagination?: { page: number; limit: number; total: number };
}

export function okResponse<T>(
  data: T,
  status = 200,
  requestId = newRequestId(),
  pagination?: { page: number; limit: number; total: number }
) {
  const body: ApiEnvelope<T> = { ok: true, data, error: null, requestId };
  if (pagination) body.pagination = pagination;
  return NextResponse.json(body, {
    status,
    headers: { "x-request-id": requestId },
  });
}

export function errorResponse(
  code: string,
  message: string,
  status = 400,
  requestId = newRequestId(),
  details?: unknown
) {
  return NextResponse.json(
    {
      ok: false,
      data: null,
      error: { code, message, ...(details !== undefined ? { details } : {}) },
      requestId,
    } satisfies ApiEnvelope<null>,
    { status, headers: { "x-request-id": requestId } }
  );
}

export function handleApiError(err: unknown, requestId: string) {
  if (err instanceof AuthError) {
    return errorResponse(err.code, err.message, err.status, requestId);
  }
  if (err instanceof ZodError) {
    return errorResponse(
      "VALIDATION_ERROR",
      err.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join("; "),
      400,
      requestId
    );
  }
  const msg = err instanceof Error ? err.message : "Unexpected server error";
  if (msg.startsWith("INSUFFICIENT_STOCK:")) {
    return errorResponse("INSUFFICIENT_STOCK", msg, 409, requestId);
  }
  if (msg.startsWith("INVALID_PO_STATUS:") || msg.startsWith("INVALID_WO_STATUS:")) {
    return errorResponse("INVALID_STATE_TRANSITION", msg, 409, requestId);
  }
  if (msg.startsWith("ADJUST_BELOW_RESERVED:")) {
    return errorResponse("RESERVATION_CONFLICT", msg, 409, requestId);
  }
  if (msg.includes("UNIT_CONVERSION_MISSING")) {
    return errorResponse("UNIT_CONVERSION_MISSING", msg, 422, requestId);
  }
  if (msg.includes("NOT_FOUND")) {
    return errorResponse("NOT_FOUND", msg, 404, requestId);
  }
  console.error(`[${requestId}]`, err);
  return errorResponse("INTERNAL_ERROR", "Operation could not be completed safely", 500, requestId);
}
