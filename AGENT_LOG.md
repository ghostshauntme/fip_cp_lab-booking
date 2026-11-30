# Agent work log

## 2026-11-30 · Plan the course project

- Read the project and defense guides.
- Drafted SPEC.md and AGENTS.md. Left application code for student approval.

## 2026-11-30 · First vertical slice

- Implemented email sign-in and the protected lab list backed by PostgreSQL.
- Checked the slice in PostgreSQL and Chromium. GitHub rejected the push because authentication was unavailable.

## 2026-11-30 · Complete the local application

- Added booking, staff inventory, Google identity linking, Gemini suggestions and the shared MCP tool handler.
- Verified booking ownership and concurrency in PostgreSQL. Tested the providers with fakes.
- A shared rate-limit bucket initially rejected the integration suite's successful sign-ins. Successful sign-ins now skip the failure quota.
- The Exercise 1 transport, hosted services and peer review remain pending.
