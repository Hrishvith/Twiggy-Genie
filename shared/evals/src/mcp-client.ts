/**
 * A test user talking to /mcp through the official MCP SDK client, the way an outside assistant
 * would. The SDK client also checks every result against the tool's declared output schema.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { httpFetch } from "./http";

export interface Profile {
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens?: string[];
  city?: string;
  budget?: number;
}

export interface ToolError {
  code: string;
  message: string;
  hint?: string;
  details?: Record<string, unknown>;
}

// Results are checked field by field in the tests, so a loose type is fine here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Data = any;

export async function createEvalToken(baseUrl: string, profile: Profile): Promise<string> {
  const response = await httpFetch(`${baseUrl}/api/eval/token`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(profile),
  });
  if (!response.ok) throw new Error(`eval token: ${response.status} ${await response.text()}`);
  return ((await response.json()) as { token: string }).token;
}

export async function connectUser(baseUrl: string, profile: Profile) {
  const token = await createEvalToken(baseUrl, profile);
  const client = new Client({ name: "twiggy-contract-tests", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
    fetch: httpFetch,
  });
  await client.connect(transport);
  // Loads the output schemas, so callTool can check results against them.
  const { tools } = await client.listTools();

  /** Calls a tool and returns its structuredContent, or the error if isError is set. */
  async function call(name: string, args: Record<string, unknown> = {}) {
    const result = await client.callTool({ name, arguments: args });
    const data = result.structuredContent as Data;
    return result.isError
      ? { ok: false as const, error: data?.error as ToolError | undefined, result }
      : { ok: true as const, data, result };
  }

  /** Calls a tool that must succeed. */
  async function must(name: string, args: Record<string, unknown> = {}): Promise<Data> {
    const outcome = await call(name, args);
    if (!outcome.ok) throw new Error(`${name} failed: ${JSON.stringify(outcome.result.content)}`);
    return outcome.data;
  }

  /** Calls a tool that must fail, and returns the error code. */
  async function fails(name: string, args: Record<string, unknown> = {}): Promise<ToolError> {
    const outcome = await call(name, args);
    if (outcome.ok) throw new Error(`${name} should have failed: ${JSON.stringify(outcome.data)}`);
    if (!outcome.error) throw new Error(`${name} failed without an error body`);
    return outcome.error;
  }

  return { token, client, tools, call, must, fails, close: () => client.close() };
}

export type McpUser = Awaited<ReturnType<typeof connectUser>>;
