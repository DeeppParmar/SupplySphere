import crypto from "crypto";
import { cookies } from "next/headers";
import { dbQuery } from "./db";
import { hasPermission, UserRole } from "./rbac";

export interface SessionUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  department: string;
  warehouse_id: string | null;
  supplier_id: string | null;
  approval_limit_usd: number;
  session_id: string;
}

const COOKIE_NAME = "supplysphere_session";

function getSecret(): string {
  return process.env.AUTH_SECRET || "supplysphere_dev_secret_change_in_prod_2026";
}

export function verifyScryptPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(derived, "hex"), Buffer.from(expectedHex, "hex"));
}

export function signToken(payload: Record<string, unknown>, ttlSeconds = 60 * 60 * 8): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto.createHmac("sha256", getSecret()).update(`${header}.${body}`).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Record<string, unknown>;
    if (typeof decoded.exp === "number" && decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export async function createSessionForUser(userId: string): Promise<{ token: string; sessionId: string }> {
  const refreshRaw = crypto.randomBytes(32).toString("hex");
  const refreshHash = crypto.createHash("sha256").update(refreshRaw).digest("hex");
  const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();

  const rows = await dbQuery<{ id: string }>(
    `INSERT INTO sessions (user_id, refresh_token_hash, expires_at) VALUES ($1, $2, $3) RETURNING id`,
    [userId, refreshHash, expiresAt]
  );
  const sessionId = rows[0].id;
  const token = signToken({ sub: userId, sid: sessionId });
  return { token, sessionId };
}

export async function setSessionCookie(token: string) {
  const store = await cookies();
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

export async function getCurrentUser(req?: Request): Promise<SessionUser | null> {
  let token: string | undefined;
  if (req) {
    const authHeader = req.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    }
  }
  if (!token) {
    const store = await cookies();
    token = store.get(COOKIE_NAME)?.value;
  }
  if (!token) return null;

  const decoded = verifyToken(token);
  if (!decoded || typeof decoded.sub !== "string" || typeof decoded.sid !== "string") {
    return null;
  }

  const rows = await dbQuery<{
    id: string;
    email: string;
    full_name: string;
    role: UserRole;
    department: string;
    warehouse_id: string | null;
    supplier_id: string | null;
    approval_limit_usd: string;
    is_active: boolean;
    revoked_at: string | null;
    expires_at: string;
  }>(
    `SELECT u.id, u.email, u.full_name, u.role, u.department, u.warehouse_id, u.supplier_id,
            u.approval_limit_usd, u.is_active, s.revoked_at, s.expires_at
     FROM users u
     JOIN sessions s ON s.user_id = u.id
     WHERE u.id = $1 AND s.id = $2`,
    [decoded.sub, decoded.sid]
  );

  const row = rows[0];
  if (!row || !row.is_active || row.revoked_at !== null) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;

  return {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    role: row.role,
    department: row.department,
    warehouse_id: row.warehouse_id,
    supplier_id: row.supplier_id,
    approval_limit_usd: Number(row.approval_limit_usd),
    session_id: decoded.sid,
  };
}

export async function requireAuth(req: Request, permission?: string): Promise<SessionUser> {
  const user = await getCurrentUser(req);
  if (!user) {
    throw new AuthError("UNAUTHORIZED", "Sign in required", 401);
  }
  if (permission && !hasPermission(user.role, permission)) {
    throw new AuthError("FORBIDDEN", `Role ${user.role} lacks permission: ${permission}`, 403);
  }
  return user;
}

export class AuthError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number
  ) {
    super(message);
  }
}
