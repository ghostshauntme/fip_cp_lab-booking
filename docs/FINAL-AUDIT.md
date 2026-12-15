# Lab Booking course project audit

The rows follow the 30 requirements in the instructor's **Project** document in order. **Defense** is assessed below. The assessment covers the course project independently of laboratory results.

PASS means the cited evidence supports the requirement. FAIL means the current evidence shows a gap. NOT VERIFIED means a live or student check is still needed.

| # | Official requirement | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Backend, frontend and relational database in one public GitHub repository | PASS | Express in `src/`, HTML in `views/`, CSS and JavaScript in `public/`, and PostgreSQL migrations in the public repository. |
| 2 | At least three entities and one many-to-many relation | PASS | Users, labs, workstations and bookings. `migrations/002_booking.sql` relates users and workstations through bookings. |
| 3 | REST API between frontend and backend | PASS | `public/labs.js` uses Fetch against resources implemented by `src/app.js` and `src/routes/bookings.js`. |
| 4 | Numbered migration for every schema change | PASS | `migrations/001_initial.sql` and `002_booking.sql`. Fresh schema and repeat application were tested in PostgreSQL. |
| 5 | Working public URL on defence day | NOT VERIFIED | Render lists a live deployment at `d43b97a`. Public HTTPS requests from the audit environment failed to connect. An ordinary browser and authenticated read are pending. |
| 6 | No committed secrets | PASS | The environment template uses configuration placeholders. A targeted scan of diffs for all eight listed main commits found no unclassified matches for common Google or GitHub token patterns, private-key headers or credential-bearing PostgreSQL URLs. The PR contains code, tests and documentation. |
| 7 | Local email/password sign-in with hashed password | PASS | `src/services/auth.js` uses salted scrypt. AC-6 and AC-17 passed against PostgreSQL. |
| 8 | Sign-in through at least one social provider | NOT VERIFIED | Google flow, PKCE and token verification passed with fakes. A real Google sign-in on Render is pending. |
| 9 | Same session and one account, linked only by verified email | PASS | Both sign-in flows use the shared session issuing logic. AC-7 checks verified linking, refusals and provisioning. `src/db/queries.js` preserves established linkage. |
| 10 | Ownership authorization in the service layer | PASS | `src/services/bookings.js` checks ownership before cancellation. AC-4 verifies a second user is refused and the owner can cancel. |
| 11 | A model feature with choice and rationale in SPEC | PASS | SPEC documents Gemini Flash-Lite for selecting a candidate from a bounded list. Local fake-provider tests exercise the feature. A live provider call remains pending. |
| 12 | Model call outside the HTTP layer | PASS | `src/services/suggestions.js` owns the provider client. HTTP and MCP invoke the suggestion service. |
| 13 | Timeout and fallback for missing key, failure or throttling | PASS | The five-second timer aborts the provider call. AC-10 tests missing client, timeout, invalid and failed replies and stale selection. Chromium exercises the no-key UI. Provider HTTP errors use the same fallback path. |
| 14 | Model output validated before user sees it | PASS | The service accepts only a candidate index and rechecks the slot against current availability. AC-9 and AC-10 passed. |
| 15 | Model tested with a fake client | PASS | `test/suggestions.test.js` injects fake selection and provider responses. |
| 16 | SPEC says what user data leaves the app | PASS | The Model section records the user's short request and bounded slot fields sent to Gemini. |
| 17 | Own MCP server over project data based on the original protocol loop | PASS | `mcp-server/server.js` retains the lecture tools and dispatches to booking handlers. The project's own stdio integration test connects to PostgreSQL. |
| 18 | Three or more additional MCP tools, descriptions at least 20 characters | PASS | Five booking tools in `src/mcp/tools.js`. The suite checks description length. |
| 19 | MCP and HTTP call the same service functions | PASS | `src/routes/bookings.js` and `src/mcp/tools.js` invoke the shared booking service. Both entry points invoke the shared suggestion service. |
| 20 | MCP uses an ordinary user session, never an admin | PASS | Each project tool resolves the token to a student session. AC-8 and AC-11 exercise identity, revocation and ownership. |
| 21 | Colour, spacing, type and radius use design tokens | PASS | Named CSS custom properties in `public/style.css` provide the theme colours, spacing scale, font family and corner radius. |
| 22 | No horizontal scrolling at 380, 768 and 1280 pixels | PASS | AC-12 checked the sign-in and lab views with Playwright/Chromium at all three widths. |
| 23 | Loading, empty, error and success states with readable errors | PASS | Sign-in has an initial empty form, pending status, errors and success redirect. The lab workspace has pending, empty, error and success messages. AC-13 now covers both JSON errors and HTML gateway failures. |
| 24 | Complete main flow by keyboard with visible focus | NOT VERIFIED | Chromium checked keyboard sign-in, visible focus, and Enter activation for booking and cancellation. The test sets lab and date via Playwright. A continuous keyboard-only tour including both selections is pending. |
| 25 | Text contrast at least 4.5:1 measured with a named tool | PASS | The Playwright/Chromium test reads computed colours and applies the WCAG relative luminance formula to core text, link and button pairs. |
| 26 | Model UI shows pending and failure | PASS | AC-13 checks “Finding a suggestion…” and the no-key fallback message in Chromium. |
| 27 | Current SPEC.md and AGENTS.md at root with required contents | PASS | SPEC contains goals, non-goals, constraints, auth, model, UI, MCP, architecture and criteria. AGENTS contains commands, layers and the permission and prohibition lists. |
| 28 | Each acceptance criterion has an ID in a test title | PASS | AC-1 through AC-18 have named tests. AC-15 is the separate smoke test, which passed locally. The public run is pending. |
| 29 | At least 80% overall automated coverage from one command | PASS | `npm run coverage` ran 20 tests with no skips and measured 85.63% lines and 83.79% branches. The separate service gate measured 100% lines. |
| 30 | Student can explain the technology, principle and file | NOT VERIFIED | Code and evidence are available for rehearsal. Only the student walkthrough and defence can establish this requirement. |

## Defence rehearsal

The instructor's format is about 25 minutes. Start with a five-minute live demo without slides. Wake the existing Render service first. Sign in, book and cancel a slot, then show a model suggestion and the no-key fallback on a separate local instance so the live credentials stay in place.

Practise answers in three parts: principle, file, decision. Open `src/routes/bookings.js` to trace a request, `src/services/bookings.js` to explain ownership, and `migrations/002_booking.sql` to show concurrent booking protection. Keep `src/services/auth.js`, `src/routes/google.js`, `src/services/suggestions.js`, `src/mcp/tools.js` and `test/slice.test.js` ready for follow-up questions. For the model price, bring the dated estimate in `READINESS.md` and identify it as an estimate. Be ready to name a rejected choice, an observed issue and the evidence for its fix. Rank the gaps before the committee asks.

## Release and live verification

1. Review the draft PR and ensure GitHub Actions passed on the latest commit. Mark it ready and merge into main when approved.
2. In the existing Render service, wait for the deployment of the new main commit to show Live and verify the SHA. Set the HTTP health check to `/health` on this service.
3. Open the public application in a fresh browser. Run the authenticated smoke test with a dedicated account and confirm that the lab list loads from hosted PostgreSQL. Book and cancel a test slot.
4. Verify live Google sign-in and one real Gemini response using `READINESS.md`. Complete the keyboard-only tour and record what the student personally checked.
5. Check topic registration and submit the course project for examiner review in My course. Admission and the defence are separate from implementation verification.

Render currently reports deploy `dep-dc72eogn74is73ecm510` live at `d43b97af5ed5aa229b95ba2e022d6e2dd56458a9`. Auto-deploy watches main. The HTTP health check path is unset. Filtered error logs returned no entries in the last seven days. The audit environment could not establish an HTTPS connection to the public endpoint. The deployed commit's health response does not itself query the database. The PR adds that check.

The course project is locally verified for its core booking flow. Public verification and the student defence checks remain open.
