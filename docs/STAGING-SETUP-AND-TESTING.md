# Staging: setup and testing (paid packages)

Short steps for whoever deploys and tests the Razorpay checkout on staging.
Use Razorpay **Test Mode** on staging. Never put live keys here.

## Part A. Set up (once)

1. **Deploy** the latest `main` (has the checkout code).
2. **Update the database (one time).** Run on the staging database:
   `npx tsx scripts/migrate-checkout.ts`
   - Safe to run again. It stops and changes nothing if it finds a problem.
   - Do NOT use `npm run db:push`. Do NOT run `scripts/seed-packages.ts` (it adds fake courses).
3. **Set these environment variables** on the staging server, then restart the app:

   | Variable | What to put |
   |---|---|
   | `RAZORPAY_KEY_ID` | Test Key ID (starts with `rzp_test_`) |
   | `RAZORPAY_KEY_SECRET` | Test key secret |
   | `RAZORPAY_WEBHOOK_SECRET` | Secret you choose for the test webhook (step 4) |
   | `WHATSAPP_GROUP_LINK` | WhatsApp group invite link (a placeholder is fine on staging) |
   | `CHECKOUT_TENANT_ID` | Only if the organisation id is not 1 (default is 1) |
   | `CHECKOUT_ALLOWED_ORIGINS` | Only for the pop-up. Not needed now (the pop-up is off). |

   The usual ones (`DATABASE_URL`, `SESSION_SECRET`, `NODE_ENV`, `PORT`) are already there. Never commit `.env`.
4. **Add a test webhook in Razorpay** (Test Mode ON, Account & Settings, Webhooks, Add):
   - URL: `<staging address>/api/payments/razorpay-webhook`
   - Secret: same value as `RAZORPAY_WEBHOOK_SECRET`
   - Events: `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`
5. **Create the packages.** Log in as admin, open **Packages & Transactions** (`/admin/packages`), click **New package**, pick a real course, fill price, original price, video hours, course days, link name. Switch it **On**.

## Part B. Test as a buyer

Use a private/incognito window (admins cannot buy; only student accounts can).

1. Open `<staging address>/checkout/<package-link>` (copy it from the Packages tab).
2. Check the page shows the right name, price and access days.
3. **Sign up** (new email, mobile number must be real-looking, not `9876543210`).
4. Click pay. In the Razorpay window use **Netbanking, any bank, Success**, or UPI ID `success@razorpay`.
   (The test QR cannot be paid from real UPI apps.)
5. You should land on the success page with the **WhatsApp link**.
6. Open **My Courses**: the course is there with an access end date.

## Part C. Check as admin

- **Packages & Transactions, Transactions tab:** the order shows **Paid**, with the payment id. Try the Year, Month and Status filters.
- **Packages tab:** that package shows "1 paid".

## Part D. Extra checks (worth doing once)

- **Tab closed early:** pay, but close the tab before the success page. After about a minute the order should still turn **Paid** (webhook).
- **Refund:** refund the payment in the Razorpay dashboard. After about 30 seconds the order shows **Refunded** and the course disappears from My Courses.
- **Failed payment:** choose **Failure** in the test bank page. The order should show **Failed** / **Not completed**, and no course is added.
- **Renew:** buy the same package again. Access end date moves forward, progress is kept.

## Landing page

- The Enroll Now buttons are plain links to `<LMS address>/checkout/<package-link>`. No script or pop-up is needed.
- Before the landing page goes live, point the links at staging, test, then switch them to the live address.
- Package links used: `sql-fundamentals`, `agile-scrum`, `power-bi-ai`, `python-data-analytics`, `data-analytics-ai`. A new package needs a new button.

## Good to know

- Test and live data are separate. Packages made on staging do not appear on the live site.
- Prices, names and hours shown on the checkout page come from the admin page. Text typed inside the landing page HTML does not change by itself.
- Student details are stored in the LMS database (`users`, `orders`, `enrollments`). Card and bank details are never stored; Razorpay handles them.
- Going live later: use `rzp_live_` keys and a new live webhook with its own secret, set only on the live server. Then do a real Rs 1 payment and refund it.
