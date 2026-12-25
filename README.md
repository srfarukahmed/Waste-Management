# ReLoop

ReLoop coordinates household and business waste collection in Dhaka. Customers book pickups, administrators assign operators, and operators record the weight and recycling outcome of each material. Customers can follow the entire request from the initial estimate to the final receipt.

**[Open ReLoop](https://loopkind-waste-management.vercel.app/)** · [Services](https://loopkind-waste-management.vercel.app/services) · [Waste categories](https://loopkind-waste-management.vercel.app/waste-categories) · [Sign in](https://loopkind-waste-management.vercel.app/login) · [Register](https://loopkind-waste-management.vercel.app/register) · [API health](https://loopkind-api.onrender.com/health)

[Folder structure](#folder-structure) · [Local demo](#local-demo) · [Persistent setup](#persistent-setup) · [Challenge features](#challenge-features) · [Deployment](#deployment) · [Testing](#testing)

> Payments use **Stripe test mode** and Bangladeshi taka (BDT). Use the local demo for walkthroughs that create or change records.

## Product tour

Visitors can explore collection services, accepted materials, examples, prices per kilogram and pickup areas without signing in. The home page includes a cost calculator, a collection walkthrough, recycling advice and frequently asked questions. The same active catalog powers the public site and booking form.

| Role | Starting route | Main tasks |
| --- | --- | --- |
| Customer | `/dashboard` | Review personal totals, book a multi-material pickup, track its timeline, cancel eligible requests, pay bills and view receipts and recycling results. |
| Operator | `/operator/dashboard` | Review assigned pickups, confirm dates and time slots, record measured weights, attach proof, enter sorting results and complete collections. |
| Admin | `/admin/dashboard` | Manage accounts, categories, prices, areas, centers and operators. Approve, assign, reassign, reject or cancel eligible requests and review operational reports. |

### Customer journey

1. **Estimate and book** at `/dashboard/request-pickup`. Choose materials, estimated kilograms, optional notes and photos, an active area, address, preferred date and time. Review the estimate before submitting.
2. **Track the request** at `/dashboard/requests`. Search by request number, filter by status, sort by date and open the details for the assigned operator, schedule, notes and processing history.
3. **Pay after weighing** from the request details. Select eligible bills if needed. The payment history at `/dashboard/payments` shows the transaction reference, method, amount, date and result.
4. **Review the outcome** after sorting. The request shows the collected, recyclable and residual weights for each material.

### Operations and administration

- **Dispatch** — `/admin/requests` supports approval, assignment to active operators, reassignment before collection and rejection with a reason. Operators see their own work at `/operator/requests`.
- **Processing** — `/operator/recycling` lists paid and completed pickups. Operators record recyclable and residual kilograms, processing notes and an optional active recycling center.
- **Accounts** — `/admin/accounts` shows role totals, contact details, account status and search by name, email or phone. Administrators can create, edit, deactivate or remove eligible accounts. Managing another administrator requires password confirmation. The system protects the last active administrator.
- **Directory** — `/admin/operators` includes assignment history and statistics. Resolve open work before deactivating an operator. Records linked to past pickups are retained.
- **Catalog** — `/admin/categories`, `/admin/areas` and `/admin/centers` manage prices, images, descriptions and availability. Removing a referenced entry deactivates it so historical requests retain their saved details.

### Shared features

- Email and password authentication, Google sign-in, role-specific navigation, profile editing, photo uploads and account security controls. Public registration creates customers only.
- In-app notifications and automatic updates for catalog and dashboard changes. The gateway signals changes and the browser retrieves authorized data.
- Light and dark themes, responsive navigation, loading indicators, confirmation dialogs and custom 401, 403, 404 and 500 views.
- OpenStreetMap area previews with optional browser location access. Users can select an area manually.
- **ReLoop Guide** answers sorting and collection questions in English and Bangla. The collapsible panel includes suggested questions and an optional Gemini mode for consenting adults. Local guidance handles pricing and pickup questions and remains available if Gemini is unavailable. Keep personal details out of chat.

## Collection and billing rules

```text
REQUESTED → APPROVED → SCHEDULED → COLLECTED → AWAITING_PAYMENT → PAID → COMPLETED
```

A customer or administrator can cancel a pickup while it is requested, approved or scheduled. An administrator can also reject it before collection. Payment state is stored separately as `UNPAID`, `PENDING`, `FAILED` or `PAID`.

**Final fee = sum of (actual kilograms × saved price per kilogram)**

The server saves rates at booking and rounds the sum to two decimal places per pickup. A later price edit does not change the saved rates. The operator enters weights only. For example, 2 kg at ৳18/kg and 4 kg at ৳12/kg cost **৳84**.

- No minimum fee or surcharge is added. Eligible unpaid legacy bookings use weight-based pricing. Paid receipts and reserved checkouts retain their recorded amounts.
- Stripe can reject small positive totals. A customer may add up to 49 other eligible bills from the same account, select all eligible bills when offered, or wait for another pickup. Nothing is preselected.
- Each pickup gets its own allocation and shares the gateway reference for the combined payment. A rounded zero balance uses a separate no-charge checkout with server verification.
- Sorting starts after verified payment. For each material, **recyclable kg + residual kg = actual kg**. Every material must move from `PENDING` to `PROCESSED` before completion.

## Challenge features

| Challenge | Implementation |
| --- | --- |
| 1. Advanced search, sorting, filtering and pagination | Search authorized records by request number, person, address, area or material. Filter by collection and payment states, sort by date and browse six rows per page. Management lists include search and status controls. |
| 2. JWT verification and resource ownership | Better Auth issues short-lived JWTs. Express checks signature, issuer, audience, expiry, session, active account and role. Queries restrict customers to their own records and operators to assigned work. |
| 3. MongoDB aggregation | Scoped aggregation pipelines calculate category weights, recyclable and residual totals, monthly collection weight, monthly requests, revenue, area counts, center recovery and status distribution. Month boundaries use Asia/Dhaka. |
| 4. Payment and processing validation | Checkout reservations, idempotency keys, verified Stripe responses and transactional writes protect against duplicate settlement. The backend checks actual weights, sorting balance and completion prerequisites. |

## Technology and architecture

| Layer | Technologies |
| --- | --- |
| Frontend | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, DaisyUI, Motion, Lucide React, Recharts |
| API | Node.js 24, Express 5, TypeScript, Zod, Helmet, Express Rate Limit |
| Identity and storage | Better Auth, MongoDB adapter, JWT, JOSE, MongoDB Atlas, Mongoose |
| Integrations | Google OAuth, Gemini, Stripe Checkout, Cloudinary, Multer, Sharp, OpenStreetMap |
| Testing and hosting | Node test runner, Playwright, Microsoft Edge, MongoDB Memory Server, GitHub, Vercel, Render |

```text
Browser → Next.js (frontend) → /api/* → Express gateway (backend)
                                        ├── Identity       authentication and sessions
                                        ├── Operations     catalog, accounts, pickups and reports
                                        ├── Integrations   uploads, images and assistant
                                        └── Billing        checkout, reconciliation and webhooks
```

The [frontend](frontend/) and [backend](backend/) have separate package manifests and lockfiles. The [gateway](backend/src/gateway.ts) rotates requests through each pool in round-robin order. The default `SERVICE=all` runs one Node process with private listeners on ports 4101–4105, including two operations listeners. This configuration shares one process and has no health-based failover.

For independent processes, run `SERVICE=identity`, `operations`, `integrations` and `billing` on private addresses. Run `SERVICE=gateway` publicly with comma-separated `IDENTITY_URLS`, `OPERATIONS_URLS`, `INTEGRATIONS_URLS` and `BILLING_URLS`. Share the application origin, database and auth secret across the services that use them. Keep provider settings consistent for catalog availability, authentication and image validation.

## Folder structure

The frontend and backend each have their own dependencies, build scripts and environment template. The tree highlights the main entry points.

```text
Waste-Management/
├── frontend/
│   ├── public/                    Pickup illustration and static assets
│   ├── src/
│   │   ├── app/
│   │   │   ├── [[...path]]/
│   │   │   │   └── page.tsx       Public and role-specific page routing
│   │   │   ├── layout.tsx         Root layout and metadata
│   │   │   ├── loading.tsx        Loading state
│   │   │   └── error.tsx          Error boundary
│   │   ├── components/            Public pages, dashboards, forms, maps and chat
│   │   ├── catalog.ts             Public catalog fetching and caching
│   │   ├── lib.ts                 Shared types, API client and pricing helpers
│   │   ├── proxy.ts               Request routing and HTTP status handling
│   │   └── sync.ts                Catalog and dashboard refresh logic
│   ├── .env.example               Frontend configuration template
│   ├── next.config.mjs            Next.js configuration and API rewrites
│   └── package.json               Frontend scripts and dependencies
├── backend/
│   ├── src/
│   │   ├── start.ts               Service startup and upstream pools
│   │   ├── gateway.ts             API routing and round-robin load balancing
│   │   ├── auth.ts                Authentication, JWTs and role checks
│   │   ├── accounts.ts            Account administration
│   │   ├── operations.ts          Catalog, dispatch and collection lifecycle
│   │   ├── billing.ts             Stripe checkout and payment verification
│   │   ├── db.ts                  MongoDB models, validation and notifications
│   │   ├── report.ts              Dashboard aggregation pipelines
│   │   ├── integrations.ts        Image uploads and Gemini requests
│   │   ├── guide.ts               Local recycling guidance
│   │   └── setup.ts               First administrator provisioning
│   ├── test/
│   │   ├── demo.ts                Disposable local preview
│   │   ├── workflow.test.ts       API and business workflow tests
│   │   └── ui.ts                  Playwright browser checks
│   ├── .env.example               Backend configuration template
│   └── package.json               Backend scripts and dependencies
├── render.yaml                    Render service blueprint
└── README.md                      Features, setup, deployment and testing
```

## Local demo

Install Git and Node.js 24 with npm. Run the following commands in PowerShell. The first run downloads MongoDB 8.0.12 for a disposable replica set.

```powershell
git clone https://github.com/srfarukahmed/Waste-Management.git
Set-Location Waste-Management
npm.cmd --prefix backend ci
npm.cmd --prefix frontend ci
npm.cmd --prefix backend run demo
```

Open a second terminal in the repository root and start the frontend.

```powershell
npm.cmd --prefix frontend run dev
```

Open [localhost:3000](http://localhost:3000). The backend prints a temporary password for `customer@example.com`, `operator@example.com` and `admin@example.com`. The demo includes materials, a service area and a recycling center. Stop both terminals with Ctrl+C. Demo data is temporary. External providers need their own configuration.

## Persistent setup

Install both packages as above. Stop the demo before starting the persistent backend. From the repository root, copy the templates once if the files do not already exist.

```powershell
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
if (!(Test-Path frontend/.env.local)) { Copy-Item frontend/.env.example frontend/.env.local }
```

### Environment variables

For a fresh secret, run `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` locally. Keep secrets in the backend environment. Only public contact and social links belong in `NEXT_PUBLIC_*` settings.

| File | Variables | Configuration |
| --- | --- | --- |
| `frontend/.env.local` ([template](frontend/.env.example)) | `API_ORIGIN` | Gateway origin, normally `http://localhost:4000`. Omit the trailing slash. Next.js rewrites browser requests to this origin. |
| Frontend | `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_PHONE`, `NEXT_PUBLIC_FACEBOOK_URL`, `NEXT_PUBLIC_GITHUB_URL`, `NEXT_PUBLIC_WEBSITE_URL` | Optional public footer details. |
| `backend/.env` ([template](backend/.env.example)) | `APP_URL`, `PORT`, `SERVICE` | Use `http://localhost:3000`, `4000` and `all` locally. |
| Backend | `MONGODB_URI`, `BETTER_AUTH_SECRET` | Atlas or a MongoDB replica set with a database name and transaction support. Generate a private random secret of at least 32 bytes. |
| Backend | `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PHONE`, `ADMIN_PASSWORD` | Temporary first-admin settings. Use an unused email and a unique password. |
| Backend | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Register the exact callback `<APP_URL>/api/auth/callback/google` for the OAuth web client. |
| Backend | `GEMINI_API_KEY`, `GEMINI_MODEL` | Configure a model available to the project to enable Gemini responses. |
| Backend | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `IMAGE_STORAGE` | Supply all three Cloudinary values for new uploads. Set `IMAGE_STORAGE=mongodb` to serve existing database images and allow fallback storage. |
| Backend | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Use a test-mode API key and the signing secret for the matching endpoint. |

Register `<gateway-origin>/api/stripe/webhook` for `checkout.session.completed`, `checkout.session.expired` and `payment_intent.payment_failed`. For local testing, forward sandbox events to `http://localhost:4000/api/stripe/webhook` and use the forwarding session's signing secret.

Uploads accept JPEG, PNG and WebP up to 5,000,000 bytes. The server checks the file signature and re-encodes images as WebP. Category images are required. Profile, waste and collection proof images are optional.

### Initialize and run

1. Configure the backend environment, then run `npm.cmd --prefix backend run setup` once from the root. The command refuses to provision another initial administrator.
2. Remove the four temporary `ADMIN_*` values. Start `npm.cmd --prefix backend run dev` and `npm.cmd --prefix frontend run dev` in separate terminals.
3. Check [gateway health](http://localhost:4000/health) and [the catalog](http://localhost:3000/api/catalog). Sign in as administrator and add active materials, prices, service areas, operators and recycling centers.

## Deployment

| Target | Settings |
| --- | --- |
| MongoDB Atlas | Create a database user scoped to the application database. Allow the backend's outbound addresses and approved development addresses. Store the URI on the backend. |
| Render | Use [render.yaml](render.yaml) or a Node web service rooted at `backend`. Build with `npm ci --include=dev && npm run build`, start with `npm start` and use `/health` for health checks. Render supplies `PORT`. Add `IMAGE_STORAGE=mongodb` manually when using database images. |
| Vercel | Import `frontend` as a Next.js project. Set `API_ORIGIN` to the HTTPS Render origin and redeploy. Use the default Next.js output directory. |

Set Render's `APP_URL` to the canonical HTTPS frontend origin. Update Google and Stripe callbacks for that environment. Run initial admin setup once against a new database, then verify [the deployed catalog](https://loopkind-waste-management.vercel.app/api/catalog) and sign-in.

## Testing

After installing dependencies, run these checks from the repository root in PowerShell.

```powershell
npm.cmd --prefix frontend run check
npm.cmd --prefix backend run build
npm.cmd --prefix backend test
```

The [workflow suite](backend/test/workflow.test.ts) starts a temporary MongoDB replica set and disposable services. It checks permissions, ownership, saved rates, billing, duplicate events, notifications, recycling and assistant responses. External service responses are simulated. A simulated Cloudinary 503 exercises fallback storage.

### Browser tests

Install Microsoft Edge, stop any running frontend development server and use a fresh terminal. Keep ports 3301 and 4401 free. Build the frontend with the same gateway origin that the test will start.

```powershell
$env:API_ORIGIN = "http://localhost:4401"
$env:TEST_API_PORT = "4401"
$env:TEST_WEB_PORT = "3301"
$env:UI_TEST = "1"
npm.cmd --prefix frontend run build
npm.cmd --prefix backend test
```

The [Playwright checks](backend/test/ui.ts) cover role navigation, forms, search, checkout clearance and chart resizing when the operator sidebar appears. The test starts both servers. Close the terminal afterwards and rebuild with the intended `API_ORIGIN` before serving another environment.

### Provider checks

Use an isolated database and test credentials. Confirm that Google sign-in survives reload, an uploaded Cloudinary image loads on the profile, and a Stripe Sandbox payment reaches all three dashboards. Check cancellation, retry, combined bills and zero-cost checkout. Ask the guide about a previous payment and confirm that it directs the customer to **Dashboard → Payments → View details** without returning private records.
