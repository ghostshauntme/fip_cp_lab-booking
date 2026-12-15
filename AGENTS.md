# Agent instructions

## Read first

Read `SPEC.md` and inspect the working tree. The student approved implementation of the project. The student owns the final scope, non-goals, acceptance criteria and verification. Work one approved slice at a time and use the agreed AC identifiers.

## Commands

Run these commands from the repository root. Use `npm run --silent mcp` for MCP clients so stdout carries only JSON-RPC.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install locked dependencies. |
| `npm run migrate` | Apply numbered migrations to the configured database. |
| `npm run seed` | Add local demo labs, workstations and provisioned users. |
| `npm start` | Run Express locally or on Render. |
| `npm test` | Run automated tests using an isolated test database. |
| `npm run coverage` | Run the automated suite and enforce at least 80% application line coverage. |
| `npm run coverage:services` | Run the automated suite and enforce 100% service line coverage. |
| `npm run test:smoke` | Verify a configured live deployment using a dedicated test account. |
| `npm run mcp` | Start the adapted Exercise 1 server with an ordinary user session. |
| `node checks/ex2.mjs` | Run the course self-check after the course starter files are available. |

Use `DATABASE_URL` and `TEST_DATABASE_URL` for separate databases. Document `PORT`, `APP_BASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL`, and `MCP_SESSION_TOKEN` in the environment example when implemented. Add harmless placeholders for any actual seed or smoke-test credentials. Keep local secrets untracked and configure production values on Render.

## Conventions

Use ECMAScript modules, parameterized SQL, and stable AC IDs.

## Layers

- `views/` contains HTML pages and `public/` contains CSS and browser JavaScript. Use native forms, accessible states and Fetch.
- `src/routes/` parses HTTP inputs, resolves the session and translates service results into HTTP responses.
- `src/services/` owns authorization, booking rules, and suggestion validation. HTTP and MCP call the same functions. Use the session identity for ownership.
- `src/db/` owns PostgreSQL access. Use parameterized queries, foreign keys and database constraints.
- `migrations/` contains numbered SQL changes. Once a migration is applied, fix it with a new migration.
- Adapt the student's Exercise 1 server for the MCP entry point after reading its code. Keep protocol details outside business services.
- `test/` contains criterion-linked tests. Exercise failure paths and assert observable outcomes.

## The MCP server

The Exercise 1 protocol loop uses the tool catalog and handler in `src/mcp/tools.js`. Reuse the web services and authorize each call as the token owner.

## Always ask before

- Changing the approved scope, adding major dependencies, or changing the approved data model, permissions, or what goes to Gemini.
- Changing acceptance criteria after implementation starts. Show the observed mismatch and let the student decide whether the spec or implementation changes.
- Performing destructive database actions or publishing, submitting or deploying project work without authorization.

## Never

- Commit secrets, log credentials or prompts, test against the production database, or call real Gemini from automated tests.
- Introduce React, TypeScript, an ORM, microservices, or framework layers without a concrete approved requirement.
- Move ownership checks into routes, bypass services in MCP, grant an MCP token staff privileges, or link on an unverified Google email.
- Weaken a test to make it pass, remove meaningful assertions, hide uncovered application code, or claim a check ran when it did not.
- Copy the lecturer's demo implementation or replace the student's Exercise 1 server with a new protocol implementation.

## Session close

Run relevant tests and report results. Update the spec and this file when approved decisions or commands change. Keep course agent-session and usage records as required by the exercise. Leave the student with the files and decisions they need to explain at the defense.
