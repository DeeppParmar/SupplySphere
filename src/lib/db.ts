import fs from "fs";
import path from "path";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";

declare global {
  var __supplyspherePgPool: Pool | undefined;
  var __supplyspherePglite: Promise<PGlite> | undefined;
}

function getPool(): Pool | null {
  const conn = process.env.DATABASE_URL;
  if (!conn) return null;
  if (!global.__supplyspherePgPool) {
    global.__supplyspherePgPool = new Pool({
      connectionString: conn,
      ssl: conn.includes("supabase.co") ? { rejectUnauthorized: false } : undefined,
      max: 10,
    });
  }
  return global.__supplyspherePgPool;
}

async function getPglite(): Promise<PGlite> {
  if (!global.__supplyspherePglite) {
    global.__supplyspherePglite = (async () => {
      const db = new PGlite();
      const migDir = path.join(process.cwd(), "supabase", "migrations");
      for (const file of ["001_schema.sql", "002_seed.sql", "003_rpcs_and_rls.sql"]) {
        const sql = fs.readFileSync(path.join(migDir, file), "utf8");
        await db.exec(sql);
      }
      return db;
    })();
  }
  return global.__supplyspherePglite;
}

export async function dbQuery<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const pool = getPool();
  if (pool) {
    const res = await pool.query(sql, params);
    return res.rows as T[];
  }
  const pgLite = await getPglite();
  const res = await pgLite.query<T>(sql, params);
  return res.rows;
}

export async function dbHealthCheck(): Promise<{ mode: "postgres" | "pglite"; ok: boolean }> {
  const pool = getPool();
  if (pool) {
    await pool.query("SELECT 1");
    return { mode: "postgres", ok: true };
  }
  const pgLite = await getPglite();
  await pgLite.query("SELECT 1");
  return { mode: "pglite", ok: true };
}
