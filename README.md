# ReLoop

For new pickups, the server adds the products of measured kilograms and the rates saved at booking, then rounds the total to two decimal places. There is no minimum pickup fee. Stripe can decline charges below the equivalent of USD 0.50 for this sandbox. ReLoop leaves declined bills unpaid without increasing their value. Existing bookings with saved minimums keep their original terms and consent requirements. Previous finalized bills and historical payments are unchanged. Finish open assignments or reassign them before collection to deactivate an operator.

### Account management

Use /admin/accounts to see role totals and search by name, email or phone. The first administrator is created by the server setup script. Existing administrators must confirm their own password to manage other administrators. Email and role are fixed after creation. Use Profile for your own details. Resolve active pickups before deactivating someone. Accounts linked to pickup history are retained. The Operators page still provides assignment statistics.

Smart waste pickup and recycling for customers, operators and administrators. Use Node 24 and npm. The Next.js App Router client is in frontend. The TypeScript Express services, MongoDB models, payment verification, reports and tests are in backend.

## Preview locally

Open two PowerShell terminals at the project root. In the first run

```powershell
Set-Location backend
npm.cmd ci
npm.cmd run demo
```

In the second run

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Open http://localhost:3000. The demo prints a temporary password for customer@example.com, operator@example.com and admin@example.com. Use only disposable data. The local replica set downloads MongoDB 8.0.12 on first use and drops demo data on shutdown. It includes sample materials, a service area and a center. Demo photos use the temporary database when Cloudinary is not configured. Google, Gemini and Stripe still require provider settings. Optional public footer settings are in frontend/.env.example. Stop both terminals with Ctrl+C.

## Persistent setup

1. Copy backend/.env.example to backend/.env. Set MONGODB_URI to an Atlas connection string including the database name, or a local replica set URI. Transactions require a replica set. Grant the application user access to just that database and restrict Atlas network access to your development and hosting addresses.
2. Set APP_URL to the exact browser origin without a trailing slash. Generate a private BETTER_AUTH_SECRET with at least 32 random bytes. Use the same value across services. Keep secrets off the client and out of Git.
3. Supply ADMIN_NAME, ADMIN_EMAIL, ADMIN_PHONE and ADMIN_PASSWORD temporarily. In backend run `npm run setup` once, then remove these four settings. The setup command refuses a second administrator. Use a strong unique password.
4. In backend run `npm run dev` in place of demo. In frontend use `npm run dev`. Log in as admin and add active categories with images and examples, areas, recycling centers and operators. Production starts with an empty catalog.
5. For Google OAuth, register APP_URL/api/auth/callback/google and configure the Google client ID and secret. Set a supported Gemini model and key. For the deployed Atlas image service, set IMAGE_STORAGE=mongodb and leave Cloudinary credentials unset. For Cloudinary uploads, supply all three Cloudinary values. Keep IMAGE_STORAGE=mongodb enabled if existing Atlas images must remain available. Uploads accept JPEG, PNG and WebP up to 5,000,000 bytes and are re-encoded. Cloudinary URLs are public to anyone with the link. Avoid sensitive photos.
6. Use Stripe test credentials only. The backend accepts restricted or standard Stripe test keys and charges in BDT. Register the backend URL plus /api/stripe/webhook for `checkout.session.completed`, `checkout.session.expired` and `payment_intent.payment_failed`. Set its signing secret and Stripe API secret. Test a card payment, cancellation, decline, retry and webhook replay when changing the billing service. A signed decline marks the attempt as failed and enables Retry payment. The same Checkout session can still succeed. Verify that the customer sees the status change in another open tab and that only one successful charge contributes to revenue. An expired or cancelled session closes the attempt as FAILED. The server verifies session metadata, amount, currency, mode and payment status. Never fulfill a payment from a redirect alone.

## Vercel, Render and Atlas

Use a private Git repository. Import frontend as a Next.js project on Vercel. Set API_ORIGIN to the HTTPS Render gateway origin without a trailing slash and rebuild when it changes. Browser traffic uses same-origin /api rewrites, including auth cookies. Use one canonical Vercel domain as APP_URL. Do not put provider keys in Vercel public variables.

The included render.yaml is a single Render web service blueprint. Review the plan and costs before provisioning. The backend builds with npm ci --include=dev and npm run build, starts with npm start and answers /health. Use the Atlas URI and provider variables above. Render supplies PORT. Run the administrator setup against the same database using the backend environment. Verify /api/catalog, login and callbacks from the deployed domain.

### Independent services and load balancing

SERVICE=all starts the gateway plus identity, operations, integrations and billing HTTP listeners in one Node process. It uses local ports 4101 through 4105 and rotates between two operations listeners. This mode shares a failure domain and CPU.

For separate deployments create four private Render services with the same backend build and start commands, setting SERVICE to identity, operations, integrations and billing respectively. Add a second operations instance for independent load sharing. Set APP_URL, MONGODB_URI and BETTER_AUTH_SECRET consistently. Identity needs Google credentials, billing needs Stripe, integrations needs the chosen image configuration and Gemini credentials. Operations needs matching image settings for URL validation. Only expose the gateway publicly.

On the gateway set SERVICE=gateway and set IDENTITY_URLS, OPERATIONS_URLS, INTEGRATIONS_URLS and BILLING_URLS to comma-separated private origins including protocol and port. Point API_ORIGIN and the Stripe webhook at this gateway. Round-robin routing does not perform health-based failover. Use platform health monitoring. Never expose private listeners directly.

## Verification

Run npm run build in both folders. Run npm test in backend for the isolated API suite. For browser checks build frontend first, then run `$env:UI_TEST="1"; npm.cmd test` in backend with Microsoft Edge installed and ports 3000 and 4000 free. The test uses temporary accounts and MongoDB, with simulated Stripe session results. See VERIFICATION.md for coverage and remaining work.




### Small pickup payments

A customer may select up to 49 other eligible unpaid pickups from the same account on the request detail page. Each fee remains the measured weight times its saved rate, summed and rounded to two decimal places per pickup. No item is preselected. If Stripe declines the total as too small, the customer can wait for more bills. There is no top-up or surcharge. A zero total uses a separate no-cost Stripe checkout and requires server verification.

The server reserves selected pickups together, verifies the session against their combined total, and records each share in one database transaction. The customer sees the shared gateway reference for each pickup. Existing single checkouts remain supported. In isolated Stripe Sandbox checks, BDT 36 and 48 settled together for BDT 84, and a zero order completed without charge. All three reached COMPLETED after recycling.
