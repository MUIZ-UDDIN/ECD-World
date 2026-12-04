/**
 * Fails fast with a readable message when required environment is missing.
 * Runs before `next build` (npm `prebuild`).
 */
import { existsSync, readFileSync } from "node:fs";

// Load .env for local builds; on the host the values are already in process.env.
if (existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/);
    if (!match) continue;
    const [, key, raw] = match;
    if (process.env[key] !== undefined) continue;
    let value = raw.trim();
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    process.env[key] = value;
  }
}

const required = ["DATABASE_URL", "SESSION_SECRET"];
const missing = required.filter((key) => !process.env[key]);

if (missing.length > 0) {
  console.error("");
  console.error("  Build stopped: missing environment variables");
  console.error(`  → ${missing.join(", ")}`);
  console.error("");
  console.error("  Add them in the host (Vercel → Settings → Environment Variables).");
  console.error("  DATABASE_URL must be a Postgres connection string in production.");
  console.error("  SQLite (file:./dev.db) only works locally — Vercel has no persistent disk.");
  console.error("");
  process.exit(1);
}

if (process.env.VERCEL && process.env.DATABASE_URL.startsWith("file:")) {
  console.error("");
  console.error("  Build stopped: DATABASE_URL points at a local SQLite file.");
  console.error("  Vercel cannot run SQLite. Use Postgres (Neon / Supabase / Vercel Postgres).");
  console.error("");
  process.exit(1);
}
