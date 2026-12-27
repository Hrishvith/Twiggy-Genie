/**
 * What each app needs to reach Twiggy, with the user's token filled in. Matches docs/CONNECT.md.
 *   - Claude (desktop app or claude.ai): a custom connector, which is two values to paste, the
 *     server URL and an Authorization header. The older config-file way (mcp-remote as a bridge)
 *     stays as a fallback; there the token goes in an env value so the header has no spaces in args.
 *   - Cursor: a one-click install link (cursor://…/mcp/install), or the same config pasted into
 *     mcp.json. The link opens the Cursor app on the user's own computer; Cursor shows the config
 *     and asks before installing.
 */
export const MCP_URL = process.env.NEXT_PUBLIC_MCP_URL ?? "http://localhost:4000/mcp";

export type Client = "claude" | "cursor";

/** The Authorization header value a client must send. */
export function authHeaderValue(token: string): string {
  return `Bearer ${token}`;
}

function cursorServer(token: string, url: string) {
  return { url, headers: { Authorization: authHeaderValue(token) } };
}

/** The JSON each client needs in its config file, with the token already filled in. */
export function clientConfig(client: Client, token: string, url = MCP_URL): string {
  const server =
    client === "cursor"
      ? cursorServer(token, url)
      : {
          command: "npx",
          args: [
            "mcp-remote",
            url,
            "--header",
            "Authorization:${AUTH_HEADER}",
            "--transport",
            "http-only",
            "--no-oauth",
          ],
          env: { AUTH_HEADER: authHeaderValue(token) },
        };
  return JSON.stringify({ mcpServers: { twiggy: server } }, null, 2);
}

/**
 * Cursor's install link: name plus the server config as base64 JSON (Cursor docs, "MCP install
 * links"). The base64 is URL-encoded because it can contain "+", "/" and "=".
 */
export function cursorInstallLink(token: string, url = MCP_URL): string {
  const config = btoa(JSON.stringify(cursorServer(token, url)));
  return `cursor://anysphere.cursor-deeplink/mcp/install?name=twiggy&config=${encodeURIComponent(config)}`;
}
