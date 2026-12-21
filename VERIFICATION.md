# Loopkind assignment audit

Source: Assignment-10_ CAT_0014.docx. References count nonempty Word paragraphs in document order, including table cells. The 744 paragraphs include headings, examples and the video link. They are not 744 independent features. The separate explanation video was not reviewed.

## Findings and fixes

- The payment table now filters and sorts individual attempts. A successful retry no longer hides a failed attempt. Transaction details expand independently of the link to the pickup.
- The quote uses the same integer calculation and rounding as the API. The booking screen reports missing service areas or categories, and the submission sends just the required fields.
- The timeline records each status transition once. Sorting updates retain their own notifications. Alerts have stable IDs, and approval and scheduling messages show the assignment or slot.
- Demo images use the temporary MongoDB database. Demo admins can edit seeded categories and users can upload photos without a Cloudinary key. Persistent installations use Cloudinary. Existing profile photos can be retained on profile edits.
- The footer has configurable sample contact values. Deactivation prompts for confirmation. The checkout return screen shows a warning if reconciliation fails.
- Reserved error URLs redirect to custom views. The app also has a React error boundary. The catch-all still handles unknown paths in the client, so a custom error view does not guarantee an HTTP error status.

## Requirement map

“Tested” means the indicated path or assertion ran locally. “Reviewed” means code inspection. “Fixture” means a controlled provider response. No production account or live payment was used.

| Word paragraphs | Feature | Verification |
|---|---|---|
| 2–8 | Exactly three roles | Tested customer signup, admin setup, privileged operator creation and role restrictions. |
| 9–41 | Navbar, profile menu, public links and footer | Reviewed Public.tsx and Home. Sample business links retained by request. |
| 42–62 | Customer-only registration, unique email, protected passwords, login | Tested email signup and sign-in with Better Auth. Reviewed email index and password policy. Google OAuth still needs a registered client. |
| 63–80 | Redirects, JWT and ownership | Tested role landing pages, denied routes, invalid bearer, deactivation, logout revocation, and access by other customers and operators. |
| 81–115 | Hero, active cards, benefits, five steps, recycling, two extras | Reviewed original truck banner, booking and services links, database catalog, coverage and FAQ. Checked home width at 390, 768 and 1280 px. |
| 116–141 | Services and categories | Shared active MongoDB catalog with example items, rates, images, details and pickup links. Inactive category excluded in API test. |
| 142–157 | Customer overview | Reviewed six scoped totals, charts and recent records. Tested paid amount and isolation from another customer. |
| 158–198 | Pickup form, quote and creation | Browser booking and API multi-material request. Rejected stale prices, duplicate materials and inactive areas. Server stamps customer, request number, status and rate snapshots. |
| 199–225 | Requests, cancellation and details | Reviewed filtering, date sort, timeline, collection notes and sorting. Tested cancellation before pickup and refusal after collection. |
| 226–241 | Payment history and profile | Checked retry history and profile updates. Role submitted in a profile edit was ignored. |
| 242–267 | Operator overview and assigned requests | Reviewed scoped summary, category and collection charts, request fields and search. Unassigned operator access denied. |
| 268–304 | Scheduling, proof, weights and fee | Tested schedule, negative weight rejection, saved-price calculation and separate confirmation step. Arbitrary submitted fee ignored. |
| 305–329 | Recycling | Tested balance, partial processing, center selection and completion guard. Validated the two processing states and totals. |
| 330–348 | Admin summary and charts | Reviewed nine cards. Tested revenue, category, area, center, monthly and sorting aggregations. |
| 349–369 | Category CRUD | Reviewed required images, example items, price and activity. Tested creation, image change, repricing and deactivation of used records. |
| 370–390 | Operators | Tested creation, deactivation of used accounts and deletion of unused accounts. Reviewed edit, assignment details and statistics. |
| 391–404 | Areas | Tested creation, activity changes, inactive area rejection and unused deletion. |
| 405–430 | Admin request actions | Tested approval, reassignment, former operator denial, mandatory rejection reason and rejection. No request deletion endpoint. |
| 431–516 | Full business workflow | Tested REQUESTED → APPROVED → SCHEDULED → COLLECTED → AWAITING_PAYMENT → PAID → COMPLETED. Separate cancellation and rejection cases. |
| 517–574 | Stripe and separate statuses | Fixture with Stripe SDK signatures. Rejected invalid signature and amount, tested cancellation, retry, replay and an unverified success return. Declined cards retry inside Stripe Checkout. Live Stripe delivery is pending. |
| 575–604 | Gemini assistant | Fixture tested multiple messages, active category context, invalid input, service failure and browser response. The prompt excludes collection records. Real answer quality remains unverified. |
| 605–623 | Loading and error states | Reviewed skeleton, submission, upload, payment and chat states. Browser checks target custom unauthorized, denied, missing and server-error headings. |
| 624–645 | Alerts and five upload contexts | Tested stored notifications, valid image decode, WebP retrieval, profile and category updates, malformed image and 5 MB limit. Reviewed optional waste, operator and proof inputs. Cloudinary remains unverified. |
| 646–662 | Validation and responsiveness | Browser form constraints and backend Zod checks. Sampled mobile, tablet and desktop widths. No exhaustive real-device testing. |
| 663–685 | Four challenges | Reviewed search, filters, date/name sorting and pagination. Tested JWT scope, reports, replay and quantity validation. Lists load scoped records and paginate client-side. |
| 686–714 | Stack | Next.js App Router, TypeScript, Tailwind, DaisyUI, Motion, Recharts, Better Auth, Express, MongoDB, Mongoose, Stripe, Gemini and Cloudinary. Local Git initialized. GitHub publishing is pending. |
| 715–744 | Design and dashboards | Reviewed shared CSS, responsive sidebar, cards, tables, charts, profile, destructive confirmations and notification links. No X logo used. |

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

Use a separate terminal for the normal demo. Rebuild without the test API_ORIGIN before serving production. The assistant failure test deliberately returns a 503 and may log a service error.

## Outstanding release work

Set Google, Gemini, Stripe and Cloudinary secrets in the backend. Test actual login callbacks, checkout and verification, provider errors and uploads on the hosted domain. Configure Atlas, Vercel and Render, and publish to the intended GitHub repository. No live resources were provisioned. The default Render blueprint runs the services in one process with round-robin HTTP routing. Independent service deployment and load testing remain separate checks. Pricing is USD and booking dates use UTC. Demo records disappear on restart.

