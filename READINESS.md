# Deployment readiness

## Live URL

The [existing Render service](https://fip-cp-lab-booking.onrender.com) is configured in `course.json`. How I checked: Render reports a live build from `main` at `d43b97a`. The HTTPS checks from the review environment could not reach Render. Run `npm run test:smoke` with that public URL and a dedicated test account to verify the hosted database-backed flow.

## Environment variables

| Variable | Use | Where it belongs |
| --- | --- | --- |
| DATABASE_URL | PostgreSQL connection string | Render secret or local environment |
| TEST_DATABASE_URL | Isolated test database | Local tests or CI test database |
| PORT, NODE_ENV | Listener port and production cookie policy | Render or local environment |
| APP_BASE_URL | Exact OAuth callback origin | Render or local environment |
| GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET | OAuth configuration | Render environment, client secret kept private |
| GEMINI_API_KEY, GEMINI_MODEL | Suggestions and model ID | Render environment, key kept private |
| SEED_EMAIL, SEED_PASSWORD, SEED_ROLE | One-time account provisioning | Private operator environment |
| SMOKE_URL, SMOKE_EMAIL, SMOKE_PASSWORD | Live test target and account | Private operator environment |
| MCP_SESSION_TOKEN | Ordinary student session for MCP | Private local environment |
| CHROMIUM_EXECUTABLE | Optional installed browser location | Test environment |

## When things fail

The health endpoint returns 503 when PostgreSQL cannot answer a readiness query. A failed application database request returns a readable error. A provider failure leaves manual booking available. Render cold-start latency should be measured once the actual service exists.

## UI states

Availability has loading, empty, error and success states. How I checked: Chromium requested an open weekday, a Saturday and a forced HTTP 503. It also checked the suggestion pending state and local fallback.

## Request waterfall

The page loads the stylesheet and JavaScript. After page initialization the script requests session details, labs, and personal bookings independently. Availability and suggestions start on form submission. Production timing is pending.

## Security

How I checked: PostgreSQL tests simulate concurrent claims, anonymous users, a second user trying to cancel, and expired sessions. Google callback tests check state and verified email using a fake provider. Session credentials and password hashes stay on the server.

## Model

The client sends the user's short request and a bounded list of free candidate times, workstation labels and temporary numeric IDs. It sends no account credentials or booking history. A timeout, rate limit, invalid result or missing key selects the earliest still-free slot.

On 30 November 2026, the standard paid rate for Gemini 2.5 Flash-Lite was USD 0.10 per million text input tokens and USD 0.40 per million output tokens. At an illustrative 1,000 input and 10 output tokens, the estimate is 1,000 × 0.10 / 1,000,000 + 10 × 0.40 / 1,000,000 = USD 0.000104. This is a list-price estimate. Actual token counts and the live account's model availability remain to be verified. [Google Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-2.5-flash-lite)

## MCP

The five tool handlers use the same services as HTTP. A valid student token is required on every call, and a student cannot cancel another user's booking. How I checked: ran the course protocol checker and a PostgreSQL-backed test through the stdio process.

## Ranked gaps

1. Public smoke, a real Google callback, and a real Gemini request are pending. The current Render deployment predates the database-aware health route, and the HTTP health check path is unset.
2. The MCP client configuration should be verified on the defense machine.
3. Exercise 5 needs a partner review and evidence of the resulting fixes.

## Manual provider verification

Use the existing Render service and a dedicated demo account. Keep provider credentials in Render's environment settings.

1. In Google Cloud, check that the authorised redirect URI is `https://fip-cp-lab-booking.onrender.com/auth/google/callback`. In Render, check that `APP_BASE_URL` is `https://fip-cp-lab-booking.onrender.com` and the Google client ID and secret are configured. If Google is in Testing, add the demo Google account as a test user.
2. Open [the sign-in page](https://fip-cp-lab-booking.onrender.com/login) in a private window. If checking account linking, sign in with the dedicated password account first and note its bookings. Sign out. Select Google sign-in with the same verified email. Expect the workspace and the same bookings. If using a new verified email instead, expect a student account without staff controls. Record the result without tokens, credentials or personal data.
3. For Gemini, confirm `GEMINI_API_KEY` and `GEMINI_MODEL` are set privately. Sign in, choose a lab and a future weekday, and click Show slots. Choose a day with free slots. Enter a short prompt such as “Find a slot after 14:00” and submit. The model path shows “Suggested slot ready.” No booking is created until Book is pressed. A banner beginning “Gemini could not suggest a slot” indicates the fallback path.
4. Check no-key fallback locally against disposable PostgreSQL. Start the app without `GEMINI_API_KEY`, then repeat the same request. Expect the fallback banner and an available slot. Leave the live service settings in place.
