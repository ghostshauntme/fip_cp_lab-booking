# Lab Booking defense notes

## Five-minute demo

Open the seeded deployment and the repository side by side. Sign in, select a future weekday, reserve a workstation, show it in My Bookings, and cancel it. Show one model suggestion, then use a demo instance without a Gemini key to show the earliest-free fallback. Verify the public deployment and wake it before the appointment.

## Trace one request

Open public/labs.js at the Book button handler. It sends the workstation ID and start instant to POST /api/bookings. Express parses JSON and resolves the session. The booking service validates the request. The query checks the fixed Sofia slot policy and inserts a row. PostgreSQL rejects duplicate workstation and time pairs. The service maps that conflict to 409 and the browser shows a readable message.

## Data and access control

A bookings row joins one user and one workstation for one hour. Foreign keys prevent dangling references. A unique constraint prevents concurrent double booking. Explain why checking availability before an insert cannot provide the same atomic guarantee. Open migrations/002_booking.sql and src/db/bookings.js.

An ordinary user may cancel their own booking. The check is in the service so the MCP caller receives the same result. A missing session is 401 and an authenticated non-owner is 403. The delete query also includes the owner ID. Open src/services/bookings.js.

## Authentication

Scrypt slows offline password guessing. A per-user random salt means equal passwords produce different stored values. The session token is random and the database stores its hash. The cookie is HttpOnly, SameSite=Lax and Secure on HTTPS deployments. Open src/services/auth.js and src/app.js.

Google OAuth state binds the callback to the browser. PKCE binds the code exchange to the browser's original login attempt. Google's library verifies the ID token against our client ID. We require the verified email claim before matching the normalized address, and prevent overwriting a different linked provider identity. Open src/routes/google.js, src/services/google.js and src/db/queries.js.

## Model and MCP

Gemini selects an ID from a bounded candidate list. Only trusted application data is rendered, and a second availability query checks the selected slot. The five-second timer aborts a slow request. Fake providers make failure cases reproducible. Open src/services/suggestions.js and test/suggestions.test.js.

MCP discovers tools and describes their arguments. The tool handler resolves an ordinary student session and delegates to the same services as the website. A tool-level refusal belongs in a tool result. Invalid protocol messages are handled by the Exercise 1 transport once integrated. Open src/mcp/tools.js and the Exercise 1 transport when supplied.

## Tests and deployment

Run npm run coverage and select AC-3 as a focused example. Two HTTP requests race against real PostgreSQL and the test checks both status codes and the final row count. The Chromium test covers the page and status transitions. Line coverage shows which code ran. Branch coverage shows which decisions ran. Neither measures whether an assertion would catch a bad result.

The Dockerfile builds one Node image. Render builds and runs the web process. Neon stores the data outside the application. The repository CI starts a separate PostgreSQL database, installs Chromium and runs both coverage gates. Verify the actual CI run and Render URL before the defense.

## Decisions and gaps

Fixed one-hour slots let PostgreSQL enforce uniqueness directly. Arbitrary intervals would require an overlap rule and complicate concurrency. This project serves one HTML workspace using native controls. A UI framework would add a second state model for a small number of pages.

The most important pending evidence is the live Render deployment and real provider sign-in. Next is integration with the student's Exercise 1 transport. Last is the partner review and the verified fixes derived from it.
