/**
 * Creates a LOCAL TEST admin for trying admin pages without using a real account.
 * Never run against production. Safe to re-run (resets the password).
 *
 * Login: test.admin@example.com / TestAdmin#2026
 * Run: npx tsx scripts/seed-test-admin.ts
 */
import "dotenv/config";

const { db, pool } = await import("../server/db");
const { users } = await import("../shared/schema");
const { hashPassword } = await import("../server/auth");
const { eq } = await import("drizzle-orm");

const TENANT_ID = Number(process.env.SEED_TENANT_ID || 1);
const USERNAME = "test.admin@example.com";

try {
  const password = await hashPassword("TestAdmin#2026");
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.username, USERNAME));
  if (existing) {
    await db.update(users).set({ password, role: "admin", tenantId: TENANT_ID }).where(eq(users.id, existing.id));
    console.log(`Test admin reset (id ${existing.id}).`);
  } else {
    const [row] = await db
      .insert(users)
      .values({
        username: USERNAME,
        password,
        firstName: "Test",
        lastName: "Admin",
        email: USERNAME,
        mobileNumber: "9000090001",
        dateOfBirth: "",
        educationLevel: "",
        schoolCollege: "",
        yearOfStudy: "",
        role: "admin",
        tenantId: TENANT_ID,
      } as any)
      .returning({ id: users.id });
    console.log(`Test admin created (id ${row.id}).`);
  }
} finally {
  await pool.end();
}
