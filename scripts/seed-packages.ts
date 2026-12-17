/**
 * Seeds SAMPLE packages taken from the Aadi Technology landing page, plus one
 * placeholder LMS course per package so payments have something to unlock.
 * Safe to re-run: existing packages (matched by slug) and courses (by title) are updated, not duplicated.
 *
 * Run: npx tsx scripts/seed-packages.ts
 * Replace with real details when the package list is confirmed.
 *
 * Local test buyer (created through /checkout, test mode only): test.buyer@example.com / TestBuyer#2026
 */
import "dotenv/config";
import pg from "pg";

const TENANT_ID = Number(process.env.SEED_TENANT_ID || 1);

const SAMPLE = [
  { slug: "sql-fundamentals", name: "SQL Fundamentals & Query Writing", category: "Database", difficulty: "Beginner", days: 10, price: 799, original: 1499 },
  { slug: "agile-scrum", name: "Agile Methodology With Scrum", category: "Project Management", difficulty: "Beginner", days: 7, price: 999, original: 1499 },
  { slug: "power-bi-ai", name: "Data Analytics for Power BI with AI", category: "Data Analytics", difficulty: "Beginner", days: 15, price: 2499, original: 3000 },
  { slug: "python-data-analytics", name: "Python for Data Analytics", category: "Data Analytics", difficulty: "Beginner", days: 15, price: 2499, original: null },
  { slug: "data-analytics-ai", name: "Data Analytics With AI", category: "Data Analytics", difficulty: "Intermediate", days: 30, price: 4999, original: null },
];

const FEATURES = ["Recorded videos", "Hinglish", "30 days LMS access"];

async function main() {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const admin = await client.query(
      "select id from users where tenant_id = $1 and role = 'admin' order by id limit 1",
      [TENANT_ID],
    );
    if (!admin.rows[0]) throw new Error(`No admin user in tenant ${TENANT_ID}; register one first.`);
    const adminId: number = admin.rows[0].id;

    await client.query("begin");
    for (const [i, p] of SAMPLE.entries()) {
      let course = await client.query("select id from courses where tenant_id = $1 and title = $2", [TENANT_ID, p.name]);
      if (!course.rows[0]) {
        course = await client.query(
          `insert into courses (title, description, category, difficulty, duration, tenant_id, created_by)
           values ($1, $2, $3, $4, $5, $6, $7) returning id`,
          [p.name, `Placeholder course for the "${p.name}" package. Add modules and videos here.`, p.category, p.difficulty, p.days, TENANT_ID, adminId],
        );
      }
      const courseId: number = course.rows[0].id;

      const pkg = await client.query(
        `insert into packages (tenant_id, name, slug, description, price_paise, original_price_paise, access_days, features, sort_order)
         values ($1, $2, $3, $4, $5, $6, 30, $7, $8)
         on conflict (tenant_id, slug) do update set
           name = excluded.name, description = excluded.description, price_paise = excluded.price_paise,
           original_price_paise = excluded.original_price_paise, access_days = excluded.access_days,
           features = excluded.features, sort_order = excluded.sort_order, updated_at = now()
         returning id`,
        [TENANT_ID, p.name, p.slug, `SAMPLE: ${p.days}-day course`, p.price * 100, p.original ? p.original * 100 : null, JSON.stringify(FEATURES), i],
      );
      await client.query(
        "insert into package_courses (package_id, course_id) values ($1, $2) on conflict do nothing",
        [pkg.rows[0].id, courseId],
      );
    }
    await client.query("commit");

    const rows = await client.query(
      `select p.id, p.slug, p.price_paise / 100 as price, p.original_price_paise / 100 as original, p.access_days,
              array_agg(c.title) as courses
         from packages p join package_courses pc on pc.package_id = p.id join courses c on c.id = pc.course_id
        where p.tenant_id = $1 group by p.id order by p.sort_order`,
      [TENANT_ID],
    );
    console.table(rows.rows.map((r) => ({ ...r, courses: r.courses.join(", ") })));
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
