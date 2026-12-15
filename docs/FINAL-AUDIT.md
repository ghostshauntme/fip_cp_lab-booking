# Lab Booking final delivery audit

This provisional 30-point matrix assesses Lab Booking as a standalone course project using the repository specification and available evidence. Laboratory results are outside this assessment. The official project and defence pages could not be retrieved during this audit. The original course checklist is required to map and verify its exact 30 items.

PASS means the evidence supports the scope named in the row. FAIL means a known requirement or check remains unmet. NOT VERIFIED means a live, manual or external check was unavailable.

| # | Audit point | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Public source and project scope | PASS | Public Lab Booking repository and goals, non-goals and stack in `SPEC.md`. |
| 2 | Documented approval and course registration | NOT VERIFIED | Registration or admission in My course requires the student account. |
| 3 | Architecture and request flow | PASS | `public/labs.js` → `src/routes/bookings.js` → `src/services/bookings.js` → `src/db/bookings.js`. |
| 4 | Setup and environment instructions | PASS | README, environment template, and tested migrate, seed and start commands. |
| 5 | Agent instructions match the architecture | PASS | `AGENTS.md` describes the existing browser, route, shared service, data and MCP layers. |
| 6 | Account provision and sign-in entry points | PASS | `src/db/seed.js` provisions password accounts and the Google flow can provision a student account. No public password registration is in the approved spec. The simulated Google callback created a student with no password hash. |
| 7 | Password sign-in and password storage | PASS | AC-6 and AC-17 passed. The password derives a salted scrypt hash. A wrong password creates no session. |
| 8 | Google callback and linking | PASS | AC-7 and provider unit tests passed using fakes. State, PKCE, audience and verified email were checked. |
| 9 | Live Google sign-in | NOT VERIFIED | Requires a deployed URL and a Google test account. |
| 10 | Session expiry and logout | PASS | The browser session and MCP tests exercised expired and revoked sessions. |
| 11 | Roles and booking ownership | PASS | AC-4 and AC-5 passed against PostgreSQL using owner, second student and staff accounts. |
| 12 | PostgreSQL schema and migrations | PASS | The tests applied numbered migrations to a fresh schema and reapplied them. Foreign keys and uniqueness were asserted. |
| 13 | Slot listing and reservation | PASS | AC-1 and AC-2 use real PostgreSQL and HTTP. |
| 14 | Cancellation and release of availability | PASS | AC-4 checks refusal for a second user, then successful cancellation by the owner and renewed availability. |
| 15 | Concurrent double-booking protection | PASS | AC-3 asserted HTTP 201 and 409 and exactly one row. The database enforces uniqueness. |
| 16 | REST refusal and readiness responses | PASS | Session, ownership and conflict tests passed. The new health test verifies 200 with PostgreSQL and 503 with a fake failing dependency. |
| 17 | Gemini request boundary | PASS | The mocked adapter tests verify the selected prompt, candidate list, request shape and response extraction. |
| 18 | Validation of model output | PASS | AC-9 and AC-10 verify trusted candidate resolution, invalid replies and current availability. |
| 19 | Timeout and no-key fallback | PASS | Fake-provider tests cover timeout and provider failure. Chromium exercised no-key fallback. |
| 20 | Live Gemini call | NOT VERIFIED | Requires private Render configuration and a permitted manual model call. |
| 21 | MCP stdio protocol | PASS | AC-11 exercised the actual JSON-RPC subprocess against PostgreSQL and verified authenticated tool discovery and booking operations. |
| 22 | Shared MCP services and caller identity | PASS | `src/mcp/tools.js` uses the HTTP service factories and requires a student session. AC-8 and AC-11 passed. |
| 23 | Responsive 380, 768 and 1280 px | PASS | Chromium AC-12 checked the sign-in and workspace widths. |
| 24 | Keyboard navigation and contrast | PASS | The Chromium test used Tab and Enter and checked the visible outline and core text ratios. Live keyboard walkthrough remains pending. |
| 25 | Four UI states | PASS | Chromium checked availability and suggestion states and booking feedback. See `docs/UI.md` for the tested cases. |
| 26 | Acceptance criteria traceability | PASS | AC-1 through AC-18 have named tests. AC-15 passed against a local production-mode process and disposable PostgreSQL. Its public run is pending. |
| 27 | Overall and service coverage | PASS | Node 26.14.0, disposable PostgreSQL and local Chrome. 20 tests passed. c8 reported 85.85% lines and 83.54% branches. The service command reported 100% lines. |
| 28 | GitHub Actions | PASS | The audited base commit passed the Test workflow. See the draft pull request for validation of the proposed branch. |
| 29 | Render, Neon and public smoke test | NOT VERIFIED | Render lists a live deployment from main at `d43b97a`. The branch records [the public URL](https://fip-cp-lab-booking.onrender.com). The review environment could not reach the public endpoints. Neon and AC-15 still need an authenticated live check. |
| 30 | Defence readiness | NOT VERIFIED | The repository contains student defence notes. The official Defence document was unavailable, and a live walkthrough and student rehearsal remain pending. |

## Verification commands

Use Node 22 or later, a disposable PostgreSQL database for `TEST_DATABASE_URL`, and Playwright Chromium.

```sh
npm ci
npx playwright install chromium
npm test
npm run coverage
npm run coverage:services
node mcp-server/check.mjs -- node mcp-server/server.js
```

Local test coverage and the MCP protocol check were run without live Google or Gemini calls. The health regression reported 200 instead of 503 on the original code and passed after the fix.

The audited base CI run is recorded here: [GitHub Actions](https://github.com/ghostshauntme/fip_cp_lab-booking/actions/runs/47751072463).

## External verification still needed

1. Obtain the exact official Project and Defence checklist text and reconcile the rows above.
2. Open the public URL recorded in `course.json` from an ordinary browser. Verify the app against the existing hosted database with the public smoke test.
3. Configure Google and Gemini in the deployment environment. Use the exact Google callback at `/auth/google/callback` on the verified domain. Keep secrets in provider and CI settings.
4. Apply migrations and provision a dedicated test account without adding account passwords to Git. Run `npm run test:smoke` with that account, then perform the Google, Gemini and keyboard walkthrough.
5. Rehearse the live walkthrough and verify the student-authored defence notes against the official Defence document. Submit the course project from the student account.

## Existing Render deployment

As of 15 December 2026, My Workspace lists `fip_cp_lab-booking` as active and connected to the repository's `main` branch. Deploy `dep-dc72eogn74is73ecm510` is live at `d43b97af5ed5aa229b95ba2e022d6e2dd56458a9`. Auto-deploy is configured on commits. The HTTP health check path is unset. Filtered app and HTTP error log queries returned no entries for the previous seven days. The local review environment could not reach the public URL, so this evidence does not establish a successful database connection.

## Release checklist

1. Review the pull request and wait for GitHub Actions to pass on its latest commit. Mark it ready for review, then merge into `main` when approved.
2. In Render, open the existing Lab Booking service. Wait for the deployment of the new `main` commit to be live. Confirm the commit SHA in the service's Deploys view.
3. Set the HTTP health check path to `/health` on the existing service and wait for the settings deployment. Open the public health endpoint, then sign in with a dedicated test account and verify that the lab list loads from hosted PostgreSQL.
4. Book and cancel a test slot and verify the Google and Gemini scenarios in `READINESS.md`. Rehearse the same workflow before the defence.
