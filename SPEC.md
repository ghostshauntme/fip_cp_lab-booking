# Lab Booking

## Project option

Lab booking.

The local application is implemented. The Exercise 1 transport and the live deployment require external setup.

## Goals

- A student can sign in, find a free university workstation for a selected day, reserve it, and cancel their own reservation.
- Lab staff can add labs and workstations and view bookings across all labs.
- A student can ask for one available slot in plain language. An MCP client can use the same booking rules as the website.

## Non-goals

- Recurring bookings, arbitrary-length reservations, and multi-workstation reservations.
- Email or push notifications, payments, and a separate mobile app.
- Public password registration or password recovery. Local accounts are provisioned for known users with verified addresses.
- Editing or deleting lab inventory, staff role management in the UI, and staff cancellation of someone else's booking.

## Constraints

- Use Node.js, Express, JavaScript, HTML, CSS, browser Fetch, and PostgreSQL on Neon through parameterized SQL with `pg`. Host the web app on Render. No React, TypeScript, ORM, or microservices.
- Keep the frontend, backend, migrations, MCP server, and tests in one public GitHub repository. Use numbered SQL migrations for every schema change.
- Store secrets in environment settings and keep them out of source, Git history, browser assets, and logs.
- Proposed booking policy for review. Use fixed one-hour slots starting at 09:00 through 16:00 in `Europe/Sofia` on weekdays. Offer future starts only. The user can always ignore the suggestion and book manually.

## Architecture

- One Express app serves static HTML/CSS/JS and a JSON REST API on the same origin. The browser sends bookings from `public/labs.js` to `src/routes/bookings.js`.
- The route resolves the caller's session and calls `src/services/bookings.js`. The service validates the request and hands it to `src/db/bookings.js`. PostgreSQL inserts the row or rejects a conflicting slot. The result flows back through the same route.
- The Exercise 1 MCP adapter will call the same application services as HTTP. Run it as a separate local process from the same codebase against the same database as the web service. The suggestion service calls an injected Gemini client.

| Table | Purpose and constraints |
| --- | --- |
| `users` | Unique normalized email, optional password hash, unique optional Google subject, student or staff role. |
| `labs` | Lab name and location. |
| `workstations` | Lab foreign key and a label unique within that lab. |
| `bookings` | User and workstation foreign keys, slot start as `timestamptz`, and uniqueness on workstation plus slot start. |
| `sessions` | Supporting table for hashed opaque tokens, user foreign key, and expiration. |

`bookings` joins users and workstations many-to-many. One row reserves one workstation for one user for one hour. Foreign keys protect references. The unique booking key decides concurrent claims atomically. A reservation conflict returns 409. Cancellation removes the owned row and opens the slot again. Stored instants are displayed in Sofia time.

| REST endpoint | Purpose |
| --- | --- |
| `GET /api/labs` | List labs for signed-in users. |
| `GET /api/labs/:id/slots?date=YYYY-MM-DD` | List available fixed slots. |
| `GET /api/bookings` | List the caller's bookings. |
| `POST /api/bookings` | Reserve a workstation at a valid start time. |
| `DELETE /api/bookings/:id` | Cancel an owned booking. |
| `POST /api/suggestions` | Suggest one slot for a selected lab and date. |
| `POST /api/labs`, `POST /api/labs/:id/workstations`, `GET /api/staff/bookings` | Staff inventory creation and booking overview. |

Use 400 for invalid fields, 401 for a missing or expired session, 403 for denied permissions, 404 for missing resources, 409 for conflicts, and 415 for unsupported request content types. Translate errors into readable UI messages.

## Auth

- **Local:** E-mail and password for provisioned accounts. Hash passwords with Node's scrypt, a unique random salt per password, and constant-time comparison. Provisioning must preserve existing users and require trusted control of the target email.
- **Provider:** Google authorization-code flow handled by the server, with state and PKCE. Use Google's library to verify the ID token and check issuer, audience, expiration, and verified email. Keep the client secret on the server.
- **Linking:** Look up an established Google subject first. For a new link, match only a verified Google email against the unique normalized email. Link and provision atomically. Reject an email match already bound to a different Google subject. A new Google account gets the student role.
- Both sign-in paths issue the same kind of expiring database-backed session. Browser cookies are HttpOnly, SameSite=Lax, and Secure in production. Logout revokes the session. Protect state-changing browser requests against cross-site submission. Services enforce staff access and booking ownership using the authenticated user.

## The model feature

- **Model:** Google Gemini 2.5 Flash-Lite (`gemini-2.5-flash-lite`), configurable through `GEMINI_MODEL`. Flash-Lite fits the narrow task of picking one entry from a small candidate list. See READINESS.md for the dated list-price estimate.
- **Input:** A short request explicitly submitted by the user and a bounded list of available slot IDs, times and workstation labels for the chosen lab and date. Tell the user the text is sent to Google and ask them to omit personal details. Send no account details, tokens, or other users' booking records. Keep prompts out of logs.
- **Output:** At most one suggested slot. Parse and validate the returned ID against the supplied candidates, then verify the slot is still available. Render trusted application data and require a separate booking action.
- **When it fails:** Abort the provider call after five seconds. For missing configuration, throttling, provider errors or invalid output, show a readable explanation and offer the earliest still-free candidate if one exists. If no slot is free, show an empty result without calling Gemini.
- Use fake clients for valid picks, timeouts, rate limits, invalid output, and slots taken while the request was running.

## MCP tools

Reuse the protocol loop and transport from the student's Exercise 1 when supplied. Adapt its two original tool entries to project data and add at least three operations. The mapping of original entries is provisional until their code is reviewed. The following five tools are the proposed complete project surface.

| Tool | Description | Matching service used by HTTP |
| --- | --- | --- |
| `list_free_slots` | List free workstation slots for a lab and a selected date. | `listFreeSlots` |
| `my_bookings` | List bookings owned by the current signed-in student. | `listMyBookings` |
| `book_slot` | Reserve one available workstation slot for the current user. | `bookSlot` |
| `cancel_booking` | Cancel a booking owned by the current signed-in user. | `cancelBooking` |
| `suggest_slot` | Suggest one free slot from a lab and date using a short request. | `suggestSlot` |

Use an ordinary student session token supplied through `MCP_SESSION_TOKEN`. Resolve and check the session for every call and expose only the listed student tools. Business failures are MCP tool errors. Invalid protocol requests receive protocol errors.

## UI

Use a sign-in page and an authenticated workspace with availability, bookings, and staff sections. Use native forms and buttons. Sign-in handles the initial form, submission, readable failures and success before navigation. The availability view shows lab and date controls, free slots and suggestions. My Bookings shows owned reservations and cancellation. The staff view shows inventory forms and the booking overview. Each view explicitly handles loading, empty, error and success states.

CSS custom properties define colour, spacing, type and radius. Check 380, 768 and 1280 px without horizontal overflow. Provide visible keyboard focus and announced asynchronous updates. Measure text contrast with a Chromium test that evaluates WCAG relative luminance using computed foreground and background colors and require 4.5:1 or more. Show pending, failed and fallback results for suggestions.

## Acceptance criteria

- [AC-1] A student selecting a lab and date sees future, unreserved one-hour slots for that lab on that Sofia calendar day.
- [AC-2] Reserving an available slot returns 201, adds one booking for the caller, and removes the slot from availability.
- [AC-3] Two concurrent requests for the same workstation and start produce one 201, one 409 and exactly one row.
- [AC-4] A student trying to cancel another user's reservation receives 403 and the row remains. The owner receives 204 and the slot becomes available again.
- [AC-5] Staff can add a lab and workstation and see bookings across labs. A student who calls those endpoints receives 403.
- [AC-6] A provisioned user can sign in locally with the correct password. A wrong password issues no session, and the stored credential is a salted hash.
- [AC-7] A verified Google address matching a local account starts a session for the existing user and exposes the same bookings. An unverified address or conflicting Google subject cannot attach to that account.
- [AC-8] Logout revokes the session for browser and MCP use, and expired sessions are rejected.
- [AC-9] With a fake model choosing a valid and still-free candidate, the UI displays that slot without creating a booking.
- [AC-10] For missing key, timeout, 429, provider failure, unknown candidate ID, or a candidate taken during the call, the UI explains the failure and shows a currently free fallback when one exists.
- [AC-11] An authenticated MCP client can list, book, cancel and request suggestions through the matching HTTP service functions. An expired token cannot act, and another user's booking cannot be cancelled.
- [AC-12] At 380, 768 and 1280 px the views have no horizontal overflow. A keyboard user can sign in, select a date, reserve and cancel with visible focus.
- [AC-13] Each view shows loading, empty, error and success states with readable errors. Suggestions show pending and failure states. Rendered text meets 4.5:1 contrast.
- [AC-14] Applying numbered migrations to a fresh PostgreSQL database creates the required foreign keys and booking uniqueness. Invalid references and duplicate slots are rejected.
- [AC-15] A smoke test against the public Render URL signs in as a test user and reads seeded labs from Neon.

### Slice 1: sign-in and the lab list

- [AC-16] A visitor opening `/labs` is redirected to `/login`, and an unauthenticated request to `/api/labs` returns 401.
- [AC-17] A seeded student signs in with e-mail and password and sees the two seeded labs with their names and locations.
- [AC-18] Changing a lab's name in the test database and reloading `/labs` displays the updated name.

## Traceability

Prefix test titles with the exact criterion ID. Slice 1 tests are in `test/slice.test.js`. Provider calls use fakes in automated tests. The live smoke test requires a deployed application. Use PostgreSQL integration tests for data, auth and HTTP, fake Gemini clients for suggestion tests, protocol tests for MCP, and browser tests for the UI. Keep a targeted live smoke test for AC-15.

| Criteria | Planned tests |
| --- | --- |
| AC-1 through AC-5, AC-14 | Booking and inventory rules, HTTP integration, numbered migrations and concurrent requests |
| AC-6 through AC-8 | Local sign-in, Google callback and session integration with a fake provider |
| AC-9 through AC-10 | Suggestion service with a fake Gemini client, plus browser state checks |
| AC-11 | MCP protocol and service integration |
| AC-12 through AC-13 | Browser viewport, keyboard, state and contrast tests |
| AC-15 | Live Render smoke test |
| AC-16 through AC-18 | Slice 1 HTTP and browser tests against PostgreSQL |

`npm run test:coverage` will run the automated suite and report coverage across application code, including files with zero hits. Require at least 80% line coverage and review branch coverage. Run the live smoke test separately.

## Spec vs result

Local PostgreSQL and Chromium tests cover sign-in, bookings, staff inventory, suggestion fallback, and the MCP tool handler. The browser uses one authenticated workspace with availability, bookings and staff sections. Pending evidence includes the Exercise 1 protocol transport and live deployments of Google OAuth and Gemini.

## Implementation plan

1. **Exercise 2, agreement.** Review the scope and criteria with the student. Check the topic registration in My course. After approval to implement, add the course starter checks and environment example. Build only the first vertical slice, from numbered migrations and seed data through local sign-in to the lab list. Run it with the student and fill in Spec vs result.
2. **Core application.** Add availability, booking and cancellation, staff inventory and overview, and database integration tests. Verify a simultaneous booking conflict and a denied cancellation.
3. **Google sign-in.** Add Google linking and test it with a fake provider. Verify a real account through the exact callback URI used in deployment.
4. **Exercise 3, model feature.** Review the feature plan with the student. Build and test the fallback first, then add the Gemini call and validation. Checkpoint the feature, tests and architecture note.
5. **MCP.** Review the supplied Exercise 1 code, confirm which entries will be adapted and which three or more are new, and wire them to the web services. Test exercise protocol behavior and ordinary session permissions.
6. **Exercise 4, deployment and UI.** Deploy from a clean clone to Render using Neon, configure Google callbacks and secrets, and verify the live app from a fresh browser. Finish the UI checklist, all AC tests, the coverage command and the required exercise checks.
7. **Exercise 5, review and defense.** Review a partner's project per the exercise. Reproduce and test reported defects before fixing them. Submit through My course for examiner review. Rehearse the defense using the public URL and the exact revision being defended.

## Defense evidence

Prepare a five-minute live demo without slides. Seed labs and accounts, wake Render in advance, sign in, book and cancel a slot, then show a suggestion and a graceful provider failure. Keep the repository open. Prepare roughly fifteen minutes of answers about functionality, decisions, evidence and ranked gaps. For each answer state the principle, open the code, and explain the choice and what would change it.

| Question area | Proposed files or evidence |
| --- | --- |
| HTTP, REST and layers | Trace a reservation through browser Fetch, Express route, service, and parameterized SQL. Explain 401, 403 and 409, safe and idempotent methods, and content types. |
| Data | Open a migration and the booking query. Explain foreign keys, transactions, the join table and concurrent reservations. |
| Auth and OAuth | Open the auth service and callback. Explain scrypt and salt, cookies, state, PKCE, ID token checks and verified-email linking. |
| Model | Open the suggestion service and fake-client tests. Show timeout, candidate validation, fallback, data sent, nondeterminism and a dated token-cost calculation. |
| MCP | Open the Exercise 1 protocol loop and tool adapter. Explain handshake, discovery, session identity and tool versus protocol errors. |
| UI | Use the keyboard at a narrow viewport, show the four states and trace a click to SQL and back. |
| Testing and deployment | Run an AC test and coverage. Explain branch versus line coverage, the test assertions, Render deploy, Neon persistence, cold starts, environment variables and the actual build and CI setup. |
| Agent collaboration | Bring a real revised plan, a real defect found and fixed, and ranked remaining gaps supported by evidence. |

Course timeline. Topic registration in My course was due on 20 November 2026. Defenses must finish by 18 December 2026, with appointments scheduled separately. Admission follows review. Passing the defense awards both grades. The exam applies if the defense is skipped or unsuccessful. The draft scoring weights are 20 for working behavior, 30 for explanation, 20 for decisions, 20 for evidence and 10 for identifying gaps.

## Course sources

- [The course project](https://webdev-course.tu-sofia.workers.dev/en/guides/project/)
- [The defence](https://webdev-course.tu-sofia.workers.dev/en/guides/defense/)
- [Exercise 2](https://webdev-course.tu-sofia.workers.dev/en/resources/exercises/2/)
