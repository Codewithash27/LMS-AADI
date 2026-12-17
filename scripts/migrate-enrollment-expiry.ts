/**
 * Adds enrollments.access_expires_at so time-limited package access (e.g. 30 days) runs out.
 * Safe to re-run. Run: npx tsx scripts/migrate-enrollment-expiry.ts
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

async function main() {
  const client = await pool.connect();
  try {
    await client.query(`ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS access_expires_at TIMESTAMP`);
    // Backfill from orders already paid before this column existed.
    const res = await client.query(`
      UPDATE enrollments e
         SET access_expires_at = o.max_expiry
        FROM (
          SELECT o.user_id, pc.course_id,
                 CASE WHEN bool_or(o.access_expires_at IS NULL) THEN NULL ELSE max(o.access_expires_at) END AS max_expiry
            FROM orders o JOIN package_courses pc ON pc.package_id = o.package_id
           WHERE o.status = 'paid'
           GROUP BY o.user_id, pc.course_id
        ) o
       WHERE e.user_id = o.user_id AND e.course_id = o.course_id
         AND e.access_expires_at IS NULL AND o.max_expiry IS NOT NULL
    `);
    console.log(`enrollments.access_expires_at ready (${res.rowCount} enrollment(s) backfilled from paid orders).`);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
