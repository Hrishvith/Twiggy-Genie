/** Phase E helper: the MCP setup snippet shown with a freshly minted token. */
import { describe, expect, it } from "vitest";
import { authHeaderValue, clientConfig, cursorInstallLink } from "../lib/ui/mcp-config";

const URL = "https://api.example.test/mcp";

describe("clientConfig", () => {
  it("gives Cursor the URL and the bearer header", () => {
    const config = JSON.parse(clientConfig("cursor", "tg_live_abc", URL));
    expect(config.mcpServers.twiggy).toEqual({
      url: URL,
      headers: { Authorization: "Bearer tg_live_abc" },
    });
  });

  it("gives Claude Desktop an mcp-remote bridge with the token in env", () => {
    const server = JSON.parse(clientConfig("claude", "tg_live_abc", URL)).mcpServers.twiggy;
    expect(server.command).toBe("npx");
    expect(server.args).toContain(URL);
    expect(server.args).toContain("Authorization:${AUTH_HEADER}");
    expect(server.env).toEqual({ AUTH_HEADER: "Bearer tg_live_abc" });
  });
});

describe("one-click setup", () => {
  it("builds Cursor's install link with the URL and bearer header in base64 JSON", () => {
    const link = cursorInstallLink("tg_live_abc", URL);
    expect(
      link.startsWith("cursor://anysphere.cursor-deeplink/mcp/install?name=twiggy&config="),
    ).toBe(true);
    const config = new globalThis.URL(link).searchParams.get("config")!;
    expect(JSON.parse(atob(config))).toEqual({
      url: URL,
      headers: { Authorization: "Bearer tg_live_abc" },
    });
  });

  it("gives Claude's custom connector the header value with Bearer", () => {
    expect(authHeaderValue("tg_live_abc")).toBe("Bearer tg_live_abc");
  });
});
