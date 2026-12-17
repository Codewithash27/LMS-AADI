/**
 * Adds packages.video_hours and packages.course_duration_days.
 * Safe to re-run. Run: npx tsx scripts/migrate-package-details.ts
 */
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(projectRoot, ".env") });

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env and set your Postgres connection string.");
  process.exit(1);
}

const { pool } = await import("../server/db");

try {
  await pool.query(`ALTER TABLE packages ADD COLUMN IF NOT EXISTS video_hours REAL`);
  await pool.query(`ALTER TABLE packages ADD COLUMN IF NOT EXISTS course_duration_days INTEGER`);
  console.log("packages.video_hours and packages.course_duration_days are in place.");
} finally {
  await pool.end();
}
