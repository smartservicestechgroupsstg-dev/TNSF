# TNSF Coimbatore bookshop

The site can deploy in preview without any secrets or migrations. Visit [/shop](https://tnsf.pages.dev/shop), [/shop#magazines](https://tnsf.pages.dev/shop#magazines) or [/shop#articles](https://tnsf.pages.dev/shop#articles). The cart holds IDs and quantities in local storage. No addresses are collected in preview.

The book titles and indicative prices in `src/shop/catalogue.js` are based on the [state publications catalogue](https://tnsf.co.in/publications/). The five [magazine listings](https://tnsf.co.in/magazines-subscriptions/) come from the site's reference data. Keep their IDs stable. Prices in that file cannot authorize a sale. The free reading section combines three original articles in `src/shop/readings.js` with published entries from the existing Worker. Entries with only an abstract are marked as summaries.

## Connect storage

1. Use the existing Cloudflare Pages project with root `frontend`, build `npm run build` and output `dist`. Pages Functions run only under `/api/store/*`. The public site and admin dashboard must use the same TNSF Worker for authentication as `store/server.js`. The server verifies the bearer session with its fixed `/api/auth/me` endpoint.
2. Create separate Cloudflare D1 databases for test and production. Apply `store/schema.sql` in each database, for example from `frontend` using `npx wrangler d1 execute YOUR_DB_NAME --remote --file=store/schema.sql`. Bind only the appropriate database as `STORE_DB` in each Pages environment and redeploy. Keep production data and credentials off preview branches.
3. Open [Admin](https://tnsf.pages.dev/admin) → **Bookshop & Orders** with an existing administrator or super administrator. Enter approved whole rupee prices, months for each print subscription and the flat India delivery fee for the entire order, including later issues. Enter 0 for included delivery. Check each authorized listing and save. Leave delivery blank to pause all new orders. Unchecked titles remain browseable.
4. Agree on available stock, delivery coverage, renewal terms, dispatch timing, support, refund policy and retention of order data before enabling sales. This version assumes delivery throughout India, one copy of a subscription per cart and up to ten copies of a book. It supports a single prepaid term per magazine starting at verified payment and no automatic renewal. The end date is exclusive. A new purchase starts a separate term.

## Razorpay UPI

Use the merchant dashboard and Cloudflare Pages settings. Never put secrets in Git, chat, client code or VITE variables.

| Pages setting | Test | Live |
| --- | --- | --- |
| STORE_MODE | test | live |
| RAZORPAY_KEY_ID | Test key ID | Live key ID |
| RAZORPAY_KEY_SECRET | Encrypted test secret | Encrypted live secret |
| RAZORPAY_WEBHOOK_SECRET | Separate encrypted test webhook secret | Separate encrypted live webhook secret |
| STORE_LIVE_APPROVED | Leave unset | yes, only after approval |

1. Configure UPI and automatic payment capture in the merchant account. Register the `payment.captured` event with the matching secret at `https://tnsf.pages.dev/api/store/webhook` for production. Use the corresponding test host for testing.
2. Start with a test binding, test keys, test webhook and test mode. Only admin and super admin accounts signed into the **public** website can open the test checkout. Use fictitious delivery data. Verify the order amount, UPI flow, cancellation, webhook recovery after closing checkout, member history and admin dispatch. Use a host approved by the existing authentication Worker.
3. Configure the separate production binding, schema and approved rates. Live checkout additionally requires the exact `https://tnsf.pages.dev` origin, live key prefix and explicit approval flag. Redeploy and confirm `/api/store/catalogue` shows the intended mode. Do not expose a live payment option before testing. The gateway controls which UPI apps and QR options are available on a reader's device.
4. To pause new orders, clear delivery in the admin panel and save. Leave the gateway and webhook configured so in-flight captures can be recorded. Reconcile any unresolved payments against Razorpay before repeating a charge or dispatching.

Prices, terms, delivery and totals are validated on the server. Order snapshots use integer rupees for lines and paise for payment amounts. A browser callback alone cannot mark an order paid. Both signed callbacks and signed webhooks require a matching captured UPI payment from the gateway. The admin list shows paid orders, shipping information and subscription expiry. Mark dispatch for the books or first issues. Use the list to fulfil subsequent issues manually. Refunds, inventory counts, tracking and renewal notices are manual. Reconcile refunds with the merchant dashboard and order records before each shipment. Limit database access, rate-limit order creation at the edge, and review abandoned orders for cleanup under TNSF's retention policy.

## Verification

Run from `frontend` with Node 24. The tests use an in-memory SQLite database and simulated payment and identity responses. No network charges are made.

```sh
npm ci
node --test test/store.test.js test/bookshop.test.js
npm run build
npx wrangler pages functions build --outfile=../bookshop-worker.js
npx wrangler pages dev dist
```

Vite alone serves the preview UI without running the Pages Functions. The production article and authentication requests use the existing TNSF Worker.

- [Razorpay web checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/)
- [Razorpay webhook validation](https://razorpay.com/docs/webhooks/validate-test/)
- [Cloudflare Pages bindings](https://developers.cloudflare.com/pages/functions/bindings/)

## Suggested prices and UPI choices

The preview calculates a book price at roughly 80% of its state reference, rounded to ₹5. Magazine suggestions are independent 12-month proposals. They exclude delivery. Check print availability, costs and any subsidy needed before approving a price. Only admin-entered rates in D1 can be billed. The admin form keeps the suggestions separate from the approved price fields.

Readers can select a preferred UPI app, all supported apps, or QR. The default leaves app discovery to Razorpay. An app preference requests the corresponding mobile web shortcode with QR still enabled. Actual availability depends on the browser, device and merchant settings. Select **All UPI apps** to clear a preference. The preview never opens checkout.

- [Razorpay mobile web apps](https://razorpay.com/docs/payments/payment-methods/upi/supported-apps/)
- [Checkout payment instruments](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/configure-payment-methods/understand-configuration/)
