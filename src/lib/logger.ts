import crypto from "crypto";

export interface LogEntry {
  level: "info" | "warn" | "error";
  event: string;
  requestId: string;
  actorId?: string;
  actorRole?: string;
  path?: string;
  status?: number;
  durationMs?: number;
  detail?: Record<string, unknown>;
}

export function newRequestId(): string {
  return crypto.randomUUID().slice(0, 12);
}

export function logEvent(entry: LogEntry): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    service: "supplysphere-web",
    ...entry,
  });
  if (entry.level === "error") {
    console.error(line);
  } else {
    console.log(line);
  }
}
