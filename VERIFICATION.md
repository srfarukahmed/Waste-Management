# ReLoop verification guide

[Live application](https://loopkind-waste-management.vercel.app/) · [Public catalog](https://loopkind-waste-management.vercel.app/api/catalog) · [Gateway health](https://loopkind-api.onrender.com/health) · [Setup and architecture](README.md)

This guide covers the three user roles, the four assignment challenges and the collection lifecycle. The recorded results refer to application revision [6cf54c3](https://github.com/srfarukahmed/Waste-Management/commit/6cf54c3). The checks below distinguish repeatable local tests from browser observations and external provider tests.

## Results at a glance

| Scope | Observed result | How it was checked |
| --- | --- | --- |
| Build and workflow | Frontend and backend builds passed. The API and browser workflow passed. | Temporary MongoDB replica set with simulated provider responses |
| Live navigation | 31 routes at 8 viewport sizes, 248 combinations. All reached the expected route with HTTP 200. No document overflow or broken image was detected. | Edge with business writes blocked |
| Dashboard accuracy | All eight admin chart datasets matched calculations from the underlying records. No fee or processed-weight discrepancy was found. | Read-only comparison of 15 pickups and 5 successful test payments totaling ৳933 |
| Mobile checkout | No overlap between the assistant launcher and checkout action in 192 checks across 32 sizes, two checkout types and three scroll positions. | Separate responsive browser run with temporary records |
| Google and Cloudinary | Sign-in survived reload. An uploaded image was delivered and saved to a test profile, then removed. | Real providers with an isolated application database |
| Stripe Sandbox | Two bills totaling ৳84 settled in one checkout. A separate zero-cost checkout completed. | Hosted test checkout, server-side reconciliation and all three dashboards |

These counts describe a particular run. A changing catalog or a different set of pickups will produce different totals. The broader viewport sweep and real-provider checks are separate from the repository test suite.

## Run the checks locally

Use Node.js 24, npm and the repository root as your working directory. Follow [the setup guide](README.md#local-demo) for a manual preview. For automated tests, close other processes using the test ports or the frontend build directory. The first run may download MongoDB 8.0.12.

### Install, build and test the API

```powershell
npm.cmd --prefix backend ci
npm.cmd --prefix frontend ci
npm.cmd --prefix backend run build
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend run check
npm.cmd --prefix backend test
```

[The workflow suite](backend/test/workflow.test.ts) creates a temporary replica set, starts the gateway and services, and provisions disposable users. It exercises application requests and uses fixtures for external services. It does not need a production database or a real payment card.

### Include browser checks

Install Microsoft Edge. Run these commands in a fresh PowerShell terminal. The build and the test must use the same API port. The test starts its own web server and gateway.

```powershell
$env:API_ORIGIN = "http://localhost:4401"
$env:TEST_API_PORT = "4401"
$env:TEST_WEB_PORT = "3301"
$env:UI_TEST = "1"

npm.cmd --prefix frontend run build
npm.cmd --prefix backend test
```

Expect a zero exit code and no failed tests. The [browser suite](backend/test/ui.ts) includes role navigation, forms, account management, responsive checks and checkout clearance. Intentional error routes produce 401, 403, 404 and 500 responses. An injected Cloudinary 503 exercises fallback storage.

Close the test terminal afterwards. Before serving a different environment, rebuild the frontend with its intended `API_ORIGIN`. The Next.js rewrite is selected at build time.

## Assignment coverage

Line ranges follow the 744 non-empty paragraphs and table entries in Assignment 10 (CAT 0014), including section headings and examples. Line 1 references the explanation video. The checks cover the written specification.

| Lines | Requirement | Review path and expected behavior |
| --- | --- | --- |
| 2–41 | Roles, navigation and footer | [Public layout](frontend/src/components/Public.tsx) and [workspace](frontend/src/components/Workspace.tsx). Guests see login and registration. Signed-in users get role-specific navigation, profile and logout. Check contact, social, category and policy links. |
| 42–80 | Authentication and access | [Authentication](backend/src/auth.ts), [initial admin](backend/src/setup.ts) and [sign-in forms](frontend/src/components/AuthPanel.tsx). Public registration creates customers. Check email uniqueness, password validation, Google access and protected routes. |
| 81–141 | Public content | [Home](frontend/src/components/Home.tsx), [area map](frontend/src/components/AreaMap.tsx) and [catalog](backend/src/operations.ts). Compare current active categories, descriptions, examples, images and rates with the public pages. Check the estimate and pickup links. |
| 142–241 | Customer dashboard | [Requests](frontend/src/components/Requests.tsx) and [dashboard](frontend/src/components/Dashboard.tsx). Check personal statistics, multi-item review, tracking, cancellation, receipts and profile updates. |
| 242–329 | Operator dashboard | [Operations](backend/src/operations.ts). Check assignment scope, scheduling, proof, notes, measured weights, price calculation, sorting and completion. |
| 330–430 | Administration | [Account controls](frontend/src/components/Accounts.tsx), [account rules](backend/src/accounts.ts) and [operations](backend/src/operations.ts). Check totals, search, editing, activation, removal protections, categories, areas, centers, dispatch and rejection reasons. |
| 431–574 | Workflow and payment states | [Pickup model](backend/src/db.ts) and [billing](backend/src/billing.ts). Verify each pickup transition independently of its payment state. Check failed and cancelled attempts, retries and receipts. |
| 575–604 | Recycling assistant | [Assistant endpoint](backend/src/integrations.ts), [local guide](backend/src/guide.ts) and [chat UI](frontend/src/components/Common.tsx). Check multiple messages, loading, fallback, consent and privacy. |
| 605–662 | Additional requirements | [Shared controls](frontend/src/components/Common.tsx), [updates](frontend/src/sync.ts) and [uploads](backend/src/integrations.ts). Check loading, validation, error pages, recipient-specific notifications, image handling and responsive layouts. |
| 663–685 | Four challenges | Follow the challenge checks below. |
| 686–714 | Technology choices | Compare the [frontend](frontend/package.json) and [backend](backend/package.json) manifests with the [technology overview](README.md#technology-and-architecture). Stripe is the selected gateway. |
| 715–744 | Visual design and dashboard usability | [Overview](frontend/src/components/Overview.tsx), [workspace](frontend/src/components/Workspace.tsx) and [browser tests](backend/test/ui.ts). Review themes, typography, card alignment, navigation, charts, tables, pagination and destructive-action confirmation. |

## Challenge checks

### 1. Search, sorting, filtering and pagination

In the admin and operator request lists, search by request number and customer name. Combine status and payment filters, reverse date order, then clear the filters. With more than six matching records, compare consecutive pages for omissions or duplicates. Confirm that operators only see their assignments. Search the account directory by name, email and phone.

**Observed** — Request search, sort and filters passed across all three roles. Admin pagination returned six rows on the second page. Client-side pagination operates on the authorized result set. See [request lists](frontend/src/components/Requests.tsx).

### 2. JWT verification and resource ownership

Open each dashboard while signed out. The browser should reach `/login`, and an unauthenticated dashboard API request should return 401. In the isolated suite, verify that a second customer cannot view or cancel another customer's request and a different operator cannot schedule it.

**Observed** — Guest redirects and role-scoped results passed. [Auth middleware](backend/src/auth.ts) verifies JWT signature, issuer, audience and expiration, then checks the session, active user and permitted role. [Database scope](backend/src/db.ts) restricts record access.

### 3. MongoDB aggregation

Compare each [report pipeline](backend/src/report.ts) with the same scoped source records. Use Asia/Dhaka month boundaries.

| Report | Independent calculation |
| --- | --- |
| Request status | Count pickups by current state. |
| Category weight | Sum actual kilograms by material. |
| Monthly collection | Group actual kilograms by collection month. |
| Monthly requests | Count requests by creation month. |
| Monthly revenue | Sum final fees of verified paid pickups by payment month. Count each pickup allocation once. |
| Area performance | Count collected pickups by service area. |
| Center recovery | Sum recyclable kilograms of processed items by center. |
| Sorting breakdown | Compare recyclable and residual totals with the actual weight of processed items. |

### 4. Payment and processing validation

Use the [billing service](backend/src/billing.ts) and [workflow tests](backend/test/workflow.test.ts) to verify these cases in a disposable environment.

| Scenario | Expected result |
| --- | --- |
| Saved price | Change a category rate after booking. The final fee uses the booked rate and measured weight. |
| Legacy pricing | A ৳90 minimum on an eligible older booking with 40 kg at ৳2/kg yields ৳80. Reading the dashboard leaves the stored record untouched. Paid receipts and existing checkout reservations retain their amounts. |
| Small positive amount | A ৳0.04 bill stays ৳0.04. If the gateway rejects it, no surcharge or successful payment is recorded. The customer can combine eligible bills or wait. |
| Combined payment | Start with no extra bills selected. Add or clear eligible bills and check the total. Reject duplicate selections, already paid pickups and other customers’ bills. |
| Failure or cancellation | Keep the request unpaid, retain the attempt outcome and allow retry. A failed attempt must not increase revenue. |
| Verification and replay | Reject mismatched amounts, currencies and modes. Repeated events must leave a single successful allocation per pickup. A return URL alone cannot settle a bill. |
| Zero balance | Complete the no-charge checkout and verify it server-side before enabling sorting. |
| Recycling | Reject invalid actual weights, unbalanced processing and premature completion. Complete only when every item is processed. |

## End-to-end walkthrough

Use an isolated database and dedicated test credentials for this section. See [provider configuration](README.md#environment-variables). Keep production data out of manual tests.

1. **Admin** — Create an active area, center, operator and two categories with images and saved rates. Confirm that inactive categories disappear from new bookings.
2. **Customer** — Register, book both materials, review the estimate and submit. Confirm a unique request number, `REQUESTED` status and `UNPAID` payment state.
3. **Admin** — Approve and assign the operator. Check the customer and operator notifications. Use separate requests to test rejection, reassignment and cancellation.
4. **Operator** — Schedule a pickup and save actual weights with optional notes and proof. Confirm the final fee and the transition from `COLLECTED` to `AWAITING_PAYMENT`.
5. **Customer** — Pay in Stripe Sandbox. Check the receipt and all dashboards after server verification. Confirm that refreshing the return page creates no duplicate payment.
6. **Operator** — Record the split for each material and complete the request. Verify the customer timeline, admin report and completion notification.

### Provider checks and limitations

- **Google OAuth** — Sign in through the registered test callback, open the customer dashboard and reload. Remove temporary callbacks when finished.
- **Cloudinary** — Upload a disposable image, check delivery and profile persistence, then remove the test asset. Confirm unsupported or oversized files are rejected.
- **Stripe** — The hosted sandbox run settled ৳36 and ৳48 together for ৳84 and completed a separate zero-cost order. The automated suite uses simulated events for failure, cancellation and replay. The provider can decline totals below its currency-dependent threshold.
- **Gemini and local guidance** — Ask about paper recycling, metal cans, waste reduction and booking. Verify the response source in the panel. Ask “Tell me my last payment amount” with Gemini off and on. The local guide should explain its access limits and direct the customer to Dashboard → Payments → View details without displaying an amount. Try a failed payment and a small bill to check retry and combined checkout instructions. Start a fresh conversation to test Gemini without payment history.
- **Mobile and desktop** — The live sweep used 320×568, 375×860, 390×844, 768×860, 844×390, 1024×860, 1366×860 and 1920×860. Two initial mobile sign-ins exceeded 16 seconds and passed on retry. The cause was not established. Edge emulation does not establish coverage on physical phones or Safari.
