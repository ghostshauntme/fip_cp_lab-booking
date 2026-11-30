# Lab Booking

University laboratory workstation booking system.

Course project for Technical University of Sofia.

## Run locally

Use Node.js 22 or later and a PostgreSQL database. A Neon connection string works
as `DATABASE_URL`. Copy `.env.example` to `.env`, then set `DATABASE_URL`,
`SEED_EMAIL` for an address you control, and a private `SEED_PASSWORD` of
12–128 characters.

```sh
npm ci
npm run migrate
npm run seed
npm start
```

Open http://localhost:3000 and sign in with the seeded account. The lab list
comes from PostgreSQL. The seed command preserves existing credentials.

For integration tests, set `TEST_DATABASE_URL` to an isolated PostgreSQL
database, install Chromium with `npx playwright install chromium`, and run
`npm test` or `npm run coverage`. Set `CHROMIUM_EXECUTABLE` to use an installed Chromium.

## Booking and integrations

Run migrations and the seed command again after updating the app. Each demo
lab gets three workstations. To provision a separate staff account, use a
different trusted email and password with `SEED_ROLE=staff`. The seed command
preserves the role and password of existing accounts.

Configure Google with `APP_BASE_URL`, `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET`. The exact redirect URI is
`APP_BASE_URL/auth/google/callback`. In Google's testing mode, add your account
as a test user. Set `GEMINI_API_KEY` and a Flash model available to your account
in `GEMINI_MODEL`. With either value missing, the suggestion uses the local
fallback.

Run the adapted Exercise 1 MCP server with `npm run --silent mcp`.
The original lecture tools are still available. The five booking tools require a
valid student session token in `MCP_SESSION_TOKEN` and use the same services as
the web API. See [MCP setup and verification](mcp-server/README.md).

## Render

Create a Node web service from the GitHub repository. Use `npm ci` as the build
command and `npm run migrate && npm start` as the start command. Use `/health` as the health check path. Set
`NODE_ENV=production`, `DATABASE_URL` to Neon and the optional provider settings
above. Run the seed command once against Neon using private credentials, then
remove those seed variables from the shell.

To verify the deployment, use an isolated demo account and set `SMOKE_URL`,
`SMOKE_EMAIL` and `SMOKE_PASSWORD` locally. Run `npm run test:smoke`.
