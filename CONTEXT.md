# Project context (handoff log)

Read this first in a new session. Append a dated entry under **Log** after each work session.

## Project
- LMS for Aadi Technology. Express + TypeScript server (`server/`), React + Vite client (`client/src/`), Postgres via Drizzle (`shared/schema.ts`).
- Run: `npm run dev` (port 5000). Second launch entry `lms-dev-5001` in `.claude/launch.json` runs on 5001 (`PORT=5001`).
- Server is `tsx` without watch: restart it after server edits.
- `.env` holds DB, session secret, Razorpay **test** keys (`rzp_test_`), `WHATSAPP_GROUP_LINK`. Never commit `.env`.

## Feature in progress: paid packages (Razorpay)
- Flow: `/checkout/:slug` → sign up / log in → `POST /api/checkout/orders` (price from DB) → Razorpay pop-up → `POST /api/checkout/orders/verify` (signature + payment fetched server-side, auto-capture) → order `paid`, courses enrolled → `/checkout/success/:id` with WhatsApp link.
- Files: `server/payments.ts`, `client/src/pages/checkout.tsx`, schema tables `packages`, `package_courses`, `orders`; routes wired in `server/routes.ts` + `client/src/App.tsx`.
- Access expiry: `enrollments.access_expires_at` (null = no expiry, e.g. admin-assigned). `storage.getEnrollmentsByUser` hides expired. Re-buying extends expiry and keeps progress. Admin re-assigning an expired course clears the expiry.
- Scripts: `npx tsx scripts/seed-packages.ts` (5 sample packages + placeholder courses), `npx tsx scripts/migrate-enrollment-expiry.ts` (adds the column; both already run locally).
- Test buyer login is in the header comment of `scripts/seed-packages.ts`; its mobile was changed to `9000090000` (Razorpay rejects `9876543210`).
- Testing payments: Test Mode QR can't be paid by real UPI apps. Use Netbanking → any bank → **Success** in the pop-up, or UPI ID `success@razorpay`.

## Status
- Done and tested: package APIs, validation, 401/404/400 checks, forged signature rejected, expiry hide/403, full test payment via netbanking (order paid, course enrolled with 30-day expiry).
- Committed on branch `feature/razorpay-checkout` (7184bb6), not merged to main or pushed.

## Next steps (in order)
1. Merge `feature/razorpay-checkout` into main (or open a PR) and push.
2. Razorpay webhook (`payment.captured` / `order.paid`) so access unlocks even if the buyer closes the tab before verify. Needs a public URL (ngrok) to test.
3. Admin page: list orders (paid/failed), manage packages (price, courses, active, publish dates).
4. Replace sample packages/placeholder courses with real ones; set real `WHATSAPP_GROUP_LINK`.
5. Landing page "Buy" buttons → `/checkout/<slug>` (packages list API: `GET /api/checkout/packages`).
6. Before going live: switch to `rzp_live_` keys in production `.env` only.

## Known quirks
- `enrolled_at` (DB `now()`) and JS-set timestamps (`paid_at`) differ by the timezone offset (timestamps without time zone). Pre-existing app-wide; harmless for now.
- Another chat's server may hold port 5000; use 5001.

## Log
- 2026-12-17: Reviewed checkout code; added enrollment access expiry + migration; fixed Razorpay phone prefill (+91); tested API and a full test-mode netbanking payment end to end. Wrote this file.
- 2026-12-17: Committed checkout work as 7184bb6 on feature/razorpay-checkout.
