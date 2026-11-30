# Lab Booking MCP server

The JSON-RPC stdio transport and the two read-only lecture tools come from the
student's [Exercise 1 server](https://github.com/ghostshauntme/webdev-273223005/blob/d5dab39/mcp-server/server.js).
The five booking tools call the same application services as the website.

From the Lab Booking repository root, install dependencies, migrate and seed
the configured PostgreSQL database. Sign in as a student in the local web app
and copy the current `lab_session` cookie value from the browser's developer
tools into the untracked local `MCP_SESSION_TOKEN` setting. Signing out or
allowing the session to expire also revokes access from the MCP client.

Set the client's command to `npm`, its arguments to `run --silent mcp`, and its
working directory to this repository. Ask the client which workstations are
free in a lab on a future date. The server writes only JSON-RPC to stdout.

Run the original handshake and lecture checks with:

```sh
node mcp-server/check.mjs -- npm run --silent mcp
```

The project's `npm test` also starts the MCP process and verifies booking
tool discovery, free slots and suggestion fallback using test PostgreSQL.
