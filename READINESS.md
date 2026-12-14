# Deployment readiness

## Live URL

Pending Render and Neon setup. Run `npm run test:smoke` with the deployed URL and a dedicated test account. How I checked: ran the same smoke test against the local production entry point and PostgreSQL.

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

1. The repository has a successful GitHub Actions run. The public URL is still absent from course.json. Verify Render, Neon and provider configuration, then run the public smoke test.
2. The MCP client configuration should be verified on the defense machine.
3. Exercise 5 needs a partner review and evidence of the resulting fixes.
