# ReLoop requirements audit

This review uses the 745 lines supplied in the latest brief, including headings, examples and separators. The table groups related lines. Each row describes evidence for that group. A workflow check uses isolated MongoDB and controlled payment and model responses. Browser checks run in Edge. Chrome and sandbox entries refer to the deployed website.

## Deployment notes

- The selected gateway is Stripe in test mode. A BDT 120 sandbox checkout returned a verified payment and a delivered webhook with HTTP 200. Customer payments and admin revenue each increased once. The sandbox pickup was completed with 8 kg recyclable and 2 kg residual. All three roles received one completion notice each. The record remains in dashboard totals.
- Google login returned to the original admin dashboard. Gemini answered a Bengali question after opt-in. No billing upgrade was requested. Local guidance remains available without consent.
- The deployed image service uses MongoDB Atlas under the alternative allowed by section 8.4. Cloudinary is supported but inactive by the project owner's decision. The footer uses the approved public email and Bangladesh phone number. Social links remain examples.
- No real payment, physical collection or production load test was performed. Cancellation and replay were tested with simulated Stripe responses. The successful hosted payment preceded the cancellation update.

## Coverage by source line

| Lines | Area | Evidence | Files | Finding |
|---|---|---|---|---|
| 1–8 | Roles | Workflow | auth.ts, operations.ts | Three roles only. Signup always creates a customer. An admin creates operators. Operators are scoped to their assigned work. |
| 9–29 | Navigation | Browser + review | Public.tsx, lib.ts | Public links, logo, mobile menu, profile dropdown and sign-out use session state. Dashboard links use each role’s base path. |
| 30–41 | Footer | Configured | Public.tsx | Dynamic category links and public policies are available. The email and phone links are tested. Facebook and Instagram still use generic destinations. |
| 42–56 | Registration | Workflow + Chrome | auth.ts, setup.ts, Public.tsx | Password signup, duplicate email rejection, field checks and Google sign-in. Existing password users can link a matching Google account from Profile. |
| 57–62 | Role restrictions | Workflow | auth.ts, operations.ts, start.ts | Provisioning and update allowlists restrict role changes. The initial setup refuses to overwrite a prior account. |
| 63–81 | Access control | Browser + workflow | page.tsx, auth.ts, lib.ts | Role landing pages, private redirects, wrong-role denial, signed JWT, active session, logout and resource isolation. |
| 82–116 | Homepage | Browser + review | Public.tsx, AreaMap.tsx | Hero, database cards, benefits, five illustrated steps, awareness, area coverage and FAQ. Public links remain accessible before login. |
| 117–126 | Services | Browser + review | Public.tsx, operations.ts | Service cards and pickup links use the same active material records as the catalog. |
| 127–143 | Category details | Browser + workflow | Public.tsx, operations.ts | Images, descriptions, examples, rates and pickup action. Deactivated records leave the public catalog. |
| 144–159 | Customer overview | Browser + workflow | Dashboard.tsx, report.ts | Personal summary, recent requests and status charts. Other customers cannot see the same records. |
| 160–200 | Booking | Browser + workflow | Requests.tsx, operations.ts | Multi-material quotes and review. Submission checks active areas, prices and duplicate materials. Stores the request number, rates, quantities and initial states. |
| 201–227 | Customer requests | Browser + workflow | Requests.tsx, operations.ts | Search, filter, date order, detail, timeline and recycling summary. Cancellation tested at each of the three early stages and refused after collection. |
| 228–237 | Payments | Browser + sandbox | Requests.tsx, billing.ts | Each attempt has a detail row. Search by transaction ID isolates the matching attempt. Successful test payment persisted after reopening. |
| 238–244 | Profile | Browser + workflow | Dashboard.tsx, operations.ts | Update name, phone and optional profile image without changing role or email. |
| 245–258 | Operator overview | Browser + workflow | report.ts, Dashboard.tsx | Assigned, new, scheduled, collected and completed totals plus collection and material charts. |
| 259–270 | Assigned requests | Browser + workflow | Requests.tsx, operations.ts | Operator filter on the server. Rows show customer, collection details, preferred date, estimated quantities and state. |
| 271–295 | Scheduling and weighing | Workflow | Requests.tsx, operations.ts | Assigned operator schedules and records actual weight, collection time and optional proof and notes. Other operators are denied. |
| 296–307 | Final price | Workflow | db.ts, operations.ts | Server uses measured weights and saved prices without a minimum for new pickups. Legacy minimums retain consent checks. The test changes catalog rates after booking and submits a false final amount that the server ignores. |
| 308–333 | Recycling | Browser + workflow | Requests.tsx, operations.ts | Paid items only. Exact weight balance and active optional center required. Duplicate sorting and premature completion are rejected. |
| 334–352 | Admin overview | Browser + workflow | report.ts, Dashboard.tsx | Summary cards and aggregation charts include revenue, material weights, location and processing totals. Month grouping uses Asia/Dhaka. |
| 353–373 | Categories | Workflow + review | Dashboard.tsx, operations.ts | Create, inspect, edit, image and pricing controls. Unused records can be deleted. Referenced materials are deactivated. |
| 330–390 | Account directory | Workflow + UI | Accounts.tsx, accounts.ts | Admin-only directory, counts by role, password confirmation for admin changes, self-removal protection and retained pickup history. |
| 374–394 | Operators | Workflow + review | Dashboard.tsx, operations.ts | Admin-managed accounts show assignments, completed count and weights. Removed used accounts become inactive. |
| 395–408 | Service areas | Workflow + review | Dashboard.tsx, operations.ts | Create and edit city, name, description and status. Test refuses inactive areas and deletes an unused area. |
| 409–435 | Admin requests | Browser + workflow | Requests.tsx, operations.ts | Search, status filters, approval, assignment, reassignment and rejection with reason. No request deletion endpoint. |
| 436–521 | Complete lifecycle | Workflow | workflow.test.ts, operations.ts | An isolated two-material pickup advances from requested through paid and completed. Each main transition generates one customer notification. |
| 522–541 | Stripe | Sandbox + workflow | billing.ts, workflow.test.ts | Stripe test checkout, signed webhook and server retrieval. Tests cover mismatched amount, cancellation, stale return, retry and repeated delivery. |
| 542–570 | State model | Workflow | db.ts, operations.ts | Nine request states, four payment states and two processing states. Payment stays separate from request completion. |
| 571–601 | Recycling assistant | Chrome + workflow | Common.tsx, integrations.ts, guide.ts | Optional adult Gemini chat with local fallback. The backend provides active categories and no personal records. Bengali and English checked. Model answers can vary. |
| 602–613 | Loading | Review | loading.tsx, Common.tsx, page.tsx | Initial data, dashboards and tables share a loading state. Submission, upload, checkout and chat expose busy states. |
| 614–620 | Error views | Browser | Public.tsx, error.tsx, next.config.mjs | Custom 401, 403, missing page and 500 views. Client-rendered views do not guarantee matching document HTTP status codes. |
| 621–632 | Notifications | Workflow | db.ts, Dashboard.tsx | MongoDB notifications follow role and recipient. Tests check each main transition and isolation from another customer. |
| 633–642 | Uploads | Configured | integrations.ts, Common.tsx | Render and Atlas serve re-encoded WebP files. Type, signature and size checks run on upload. Cloudinary remains available and was not exercised. |
| 643–653 | Validation | Browser + workflow | Common.tsx, auth.ts, operations.ts | Client and server check fields, quantities, saved rates and recycling balance. Stripe validates card input. |
| 654–660 | Responsive screens | Browser | ui.ts, style.css | Width checks at phone, tablet and desktop sizes in Edge. Coverage includes public and role-specific routes. |
| 661–663 | Search and paging | Browser + review | Requests.tsx, Dashboard.tsx | Filter, search, sort and paginate scoped records. Pagination happens in the browser. |
| 664–665 | JWT and ownership | Workflow | auth.ts, db.ts | Issuer, audience, expiration, current session and account status are checked. Data queries include the caller’s ownership scope. |
| 666–676 | Aggregations | Workflow | report.ts | MongoDB groups actual collection, sales and recycling data by month, area, category, center and status. Tested a month boundary in Dhaka. |
| 677–684 | Advanced validation | Workflow | billing.ts, db.ts, operations.ts | Unique transaction index, idempotency keys, verified amount, retry isolation, positive actual weights and balanced processing. |
| 685–702 | Stack | Review | package.json, gateway.ts | Next App Router, TypeScript, DaisyUI, Tailwind, Motion, Better Auth, Express, MongoDB, Mongoose, Stripe, Gemini and Recharts. Render runs the gateway and logical services in one process. |
| 703–706 | Payment options | Selected | billing.ts | Stripe is the chosen gateway. SSLCommerz is an alternative. Real charges are disabled. |
| 707–714 | AI and tooling | Configured | integrations.ts, package.json | Gemini runs server-side. Zod and native form constraints handle validation. Cloudinary is optional in this deployment. Source is versioned on GitHub. |
| 715–728 | Visual design | Review + browser | style.css, Dashboard.tsx, Public.tsx | Shared theme, cards, typography, imagery, icons and motion. No X link. Visual quality is a design judgment. |
| 729–739 | Dashboard design | Browser + review | Dashboard.tsx, Requests.tsx | Responsive sidebar, charts, pagination, search, profile, notifications and confirmation prompts. |
| 740–745 | Device coverage | Browser | ui.ts | Viewport checks cover representative screens. Physical devices and every browser combination were not tested. |

## Repeat the tests

Run npm ci in each folder if dependencies are missing. Run npm run build in both. In backend run npm test for the API suite. To run browser tests while a demo occupies the normal ports, use PowerShell from the repository root with Edge installed.

```powershell
$env:API_ORIGIN = "http://localhost:4401"
$env:TEST_API_PORT = "4401"
$env:TEST_WEB_PORT = "3301"
$env:UI_TEST = "1"
Set-Location frontend
npm.cmd run build
Set-Location ../backend
npm.cmd test
```

Use a separate terminal for the normal demo. Rebuild without the test API_ORIGIN before serving production.


### Small pickup payments

A customer may select up to 49 other eligible unpaid pickups from the same account on the request detail page. Each fee remains the measured weight times its saved rate, summed and rounded to two decimal places per pickup. No item is preselected. If Stripe declines the total as too small, the customer can wait for more bills. There is no top-up or surcharge. A zero total uses a separate no-cost Stripe checkout and requires server verification.

The server reserves selected pickups together, verifies the session against their combined total, and records each share in one database transaction. The customer sees the shared gateway reference for each pickup. Existing single checkouts remain supported. In isolated Stripe Sandbox checks, BDT 36 and 48 settled together for BDT 84, and a zero order completed without charge. All three reached COMPLETED after recycling.
