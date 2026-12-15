# Lab Booking course project audit

The rows follow the 30 requirements in the instructor's **Project** document in order. **Defense** is assessed below. The assessment covers the course project independently of laboratory results.

PASS means the cited evidence supports the requirement. FAIL means the current evidence shows a gap. NOT VERIFIED means a live or student check is still needed.

| # | Official requirement | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Backend, frontend and relational database in one public GitHub repository | PASS | Express in `src/`, HTML in `views/`, CSS and JavaScript in `public/`, and PostgreSQL migrations in the public repository. |
| 2 | At least three entities and one many-to-many relation | PASS | Users, labs, workstations and bookings. `migrations/002_booking.sql` relates users and workstations through bookings. |
| 3 | REST API between frontend and backend | PASS | `public/labs.js` uses Fetch against resources implemented by `src/app.js` and `src/routes/bookings.js`. |
| 4 | Numbered migration for every schema change | PASS | `migrations/001_initial.sql` and `002_booking.sql`. Fresh schema and repeat application were tested in PostgreSQL. |
| 5 | Working public URL on defence day | PASS | Render reports the application release live at `9bf6089`. The student confirmed signing in, loading laboratories, creating a booking and cancelling it on the public site. Recheck availability on defence day. |
| 6 | No committed secrets | PASS | The environment template uses configuration placeholders. A targeted scan of diffs for all eight listed main commits found no unclassified matches for common Google or GitHub token patterns, private-key headers or credential-bearing PostgreSQL URLs. The PR contains code, tests and documentation. |
| 7 | Local email/password sign-in with hashed password | PASS | `src/services/auth.js` uses salted scrypt. AC-6 and AC-17 passed against PostgreSQL. |
| 8 | Sign-in through at least one social provider | PASS | The student confirmed a successful live Google sign-in on Render. The automated suite separately checks callback state and provider claims using fakes. |
| 9 | Same session and one account, linked only by verified email | PASS | Both sign-in flows use the shared session issuing logic. AC-7 checks verified linking, refusals and provisioning. `src/db/queries.js` preserves established linkage. |
| 10 | Ownership authorization in the service layer | PASS | `src/services/bookings.js` checks ownership before cancellation. AC-4 verifies a second user is refused and the owner can cancel. |
| 11 | A model feature with choice and rationale in SPEC | PASS | SPEC explains Gemini Flash-Lite for selecting a candidate from a bounded list. The local suite uses a fake provider. The student confirmed a successful live recommendation. |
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
| 24 | Complete main flow by keyboard with visible focus | PASS | The student confirmed completing the main flow on the deployed site using the keyboard with visible focus. The Chromium suite independently checks keyboard sign-in and key activation for booking and cancellation. |
| 25 | Text contrast at least 4.5:1 measured with a named tool | PASS | The Playwright/Chromium test reads computed colours and applies the WCAG relative luminance formula to core text, link and button pairs. |
| 26 | Model UI shows pending and failure | PASS | Chromium checks the pending and no-key fallback messages. The student confirmed that fallback also worked on the deployed site. The precise live failure mode was not recorded. |
| 27 | Current SPEC.md and AGENTS.md at root with required contents | PASS | SPEC contains goals, non-goals, constraints, auth, model, UI, MCP, architecture and criteria. AGENTS contains commands, layers and the permission and prohibition lists. |
| 28 | Each acceptance criterion has an ID in a test title | PASS | AC-1 through AC-18 have named tests. AC-15 passed against a local production-mode instance. The student manually confirmed password sign-in and the lab list on Render. The standalone public smoke command was not run as part of this audit. |
| 29 | At least 80% overall automated coverage from one command | PASS | The last recorded local run of `npm run coverage` passed 20 tests and measured 86.10% lines. Service line coverage was 100%. The merged application commit passed both coverage gates in GitHub Actions. |
| 30 | Student can explain the technology, principle and file | NOT VERIFIED | The student confirmed the live workflow. An oral walkthrough of the technology choices, source files and decisions remains to be demonstrated. |

## Defence rehearsal

The instructor's format is about 25 minutes. Start with a five-minute live demo without slides. Wake the existing Render service first. Sign in, book and cancel a slot, then show a model suggestion and the no-key fallback on a separate local instance so the live credentials stay in place.

Practise answers in three parts: principle, file, decision. Open `src/routes/bookings.js` to trace a request, `src/services/bookings.js` to explain ownership, and `migrations/002_booking.sql` to show concurrent booking protection. Keep `src/services/auth.js`, `src/routes/google.js`, `src/services/suggestions.js`, `src/mcp/tools.js` and `test/slice.test.js` ready for follow-up questions. For the model price, bring the dated estimate in `READINESS.md` and identify it as an estimate. Be ready to name a rejected choice, an observed issue and the evidence for its fix. Rank the gaps before the committee asks.

## Release and live verification

- PR #2 was merged into main as `9bf6089a52414f44206ea5ec18fdab3699a4e320`. The [GitHub Actions run](https://github.com/ghostshauntme/fip_cp_lab-booking/actions/runs/49470011002) passed for that application release.
- Render reports deployment `dep-dcgcri0ae00c73drvohg` live at the same commit, completed on 15 December 2026 at 05:19 UTC. [Public application](https://fip-cp-lab-booking.onrender.com)
- The student confirmed live password and Google sign-in, loading the lab list, booking and cancellation, a successful Gemini recommendation, working fallback, and a keyboard-only main flow with visible focus.
- Live account linking with the same email, individual provider failure modes, and the standalone public smoke command were not separately verified in this audit. Account linking and failure cases are covered by local automated tests. The Render HTTP health check path was unset when inspected.

## Before submission

1. Rehearse the five-minute demo and answer the defence questions in your own words. Open the source files and explain the principle, the code and the decision for each example.
2. On defence day, open the public URL early and confirm the demo account can sign in and read the labs. Keep the existing fallback ready to demonstrate.
3. Confirm the topic and repository link in My course and submit Lab Booking for examiner review. Admission remains an examiner decision.
