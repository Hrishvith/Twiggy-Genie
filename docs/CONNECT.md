# Connecting MCP clients

The MCP endpoint is `POST <API_URL>/mcp`: Streamable HTTP, stateless, with a bearer token in the
`Authorization` header. Replace `<API_URL>` with the deployed API (e.g.
`https://twiggy-genie-api-eu7o.onrender.com`, the live one) or `http://localhost:4000` locally.

## 1. Get a token

Either a test user with a chosen profile (no account needed):

```bash
curl -X POST <API_URL>/api/eval/token -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

or, for your own account: log in on the website, then `POST /api/me/mcp-token`, or
use the button on the Genie profile page (it also shows the ready config for Claude Desktop and Cursor). Both return `{"token": "tg_live_..."}`. Keep the token
secret: it lets a client order food as you.

## 2. MCP Inspector

Needs Node 22.23 or newer.

```bash
npx @modelcontextprotocol/inspector
```

In the browser window: choose the **Streamable HTTP** transport, enter `<API_URL>/mcp`, add a
header `Authorization` with value `Bearer tg_live_...`, and connect. Then try:
`search_restaurants` → `get_menu` (`R001`) → `add_to_cart` (`D0001`) → `preview_order` →
`place_order` with the `confirmation_id` → `track_order`. Also try `place_order` with a made-up
id: it must fail with `CONFIRMATION_NOT_FOUND`.

Command-line mode, handy for a quick check:

```bash
npx @modelcontextprotocol/inspector --cli <API_URL>/mcp --transport http \
  --header "Authorization: Bearer tg_live_..." --method tools/list
```

## 3. Cursor

**Easiest:** on the web app's Profile page, create a token, choose **Cursor** and click
**Add to Cursor**. It opens Cursor's install dialog with the URL and your token filled in
(Cursor's `cursor://anysphere.cursor-deeplink/mcp/install` link); click Install. The manual
way below does the same thing.

Add to `.cursor/mcp.json` in a project, or `~/.cursor/mcp.json` for all projects:

```json
{
  "mcpServers": {
    "twiggy": {
      "url": "<API_URL>/mcp",
      "headers": { "Authorization": "Bearer tg_live_..." }
    }
  }
}
```

Not verified against Cursor's current docs (their docs page was unreachable while this was
written). If Cursor rejects it, check its MCP settings page for the current remote-server format.

## 4. Claude Desktop

**Easiest (no config file, no Node.js):** in Claude (desktop app or claude.ai) open
**Settings → Connectors → Add custom connector**, name it Twiggy, paste the server URL
(`https://twiggy-genie-api-eu7o.onrender.com/mcp`), and under **Request headers** add
`Authorization` = `Bearer <your token>`. The Profile page shows all three values with copy
buttons. Claude then reaches the server from Anthropic's cloud, which works because the server is
public. The config-file way below still works and connects from your own computer.

Claude Desktop starts local (stdio) servers, so `mcp-remote` bridges to our HTTP endpoint. In
Claude Desktop: Settings → Developer → Edit Config, then add:

```json
{
  "mcpServers": {
    "twiggy": {
      "command": "npx",
      "args": [
        "mcp-remote",
        "<API_URL>/mcp",
        "--header",
        "Authorization:${AUTH_HEADER}",
        "--transport",
        "http-only",
        "--no-oauth"
      ],
      "env": { "AUTH_HEADER": "Bearer tg_live_..." }
    }
  }
}
```

Why it looks like this:

- `Authorization:${AUTH_HEADER}` has no space after the colon, and the token lives in `env`:
  on Windows, Claude Desktop does not escape spaces inside `args`.
- `--no-oauth`: we use a fixed token, so mcp-remote must not start a browser login after a 401.
- `--transport http-only`: we serve Streamable HTTP only, no old-style SSE.
- For a local `http://` URL add `--allow-http`.

Restart Claude Desktop, then ask: "Find me something spicy and vegetarian under ₹300."

## Troubleshooting

- **401 UNAUTHORIZED**: the header must be exactly `Authorization: Bearer <token>`. Eval tokens
  never expire; session cookies do not work on `/mcp`.
- **Corrupted responses from this computer only** ("Invalid character in chunk size", the
  client hangs, or JSON parse errors): some antivirus products inspect web traffic and rewrite
  responses on paths ending in `/mcp`. Avast does this (found while building this project), also
  for HTTPS when its HTTPS scanning is on. Add an exception for the API URL and `localhost` in
  the antivirus's web protection settings, or test from another machine. The server is fine:
  `pnpm test:mcp-contract` passes because the local tests use a named pipe, not the network.
- **GET /mcp returns 405**: correct. The server is stateless: no event stream to open, no session
  to delete. All MCP messages are POSTs.
