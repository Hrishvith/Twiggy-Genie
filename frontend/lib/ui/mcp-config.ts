/**
 * The MCP config each app needs to reach Twiggy, with the user's token filled in. Matches
 * docs/CONNECT.md: Cursor speaks HTTP directly; Claude Desktop starts mcp-remote as a bridge.
 * The token goes in an env value for Claude Desktop so the header has no spaces in args.
 */
const MCP_URL = process.env.NEXT_PUBLIC_MCP_URL ?? "http://localhost:4000/mcp";

export type Client = "claude" | "cursor";

/** The JSON each client needs, with the token already filled in. */
export function clientConfig(client: Client, token: string, url = MCP_URL): string {
  const server =
    client === "cursor"
      ? { url, headers: { Authorization: `Bearer ${token}` } }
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
          env: { AUTH_HEADER: `Bearer ${token}` },
        };
  return JSON.stringify({ mcpServers: { twiggy: server } }, null, 2);
}
