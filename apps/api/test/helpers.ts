/** Starts the API on a free port against the test database, and calls it over real HTTP. */
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { loadConfig } from "../src/config";
import { connect } from "../src/db/client";

interface CallOptions {
  method?: string;
  token?: string;
  cookie?: string;
  body?: unknown;
}

export async function startApi(env: Record<string, string> = {}) {
  const url = process.env.TEST_DATABASE_URL!;
  const { db, close } = connect(url);
  const limits = { EVAL_TOKENS_PER_MINUTE: "10000", AUTH_ATTEMPTS_PER_MINUTE: "10000" };
  const app = createApp(db, loadConfig({ DATABASE_URL: url, ...limits, ...env }));
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  async function call(path: string, { method, token, cookie, body }: CallOptions = {}) {
    const headers: Record<string, string> = {};
    if (token) headers.authorization = `Bearer ${token}`;
    if (cookie) headers.cookie = cookie;
    if (body !== undefined) headers["content-type"] = "application/json";
    const response = await fetch(base + path, {
      method: method ?? (body === undefined ? "GET" : "POST"),
      headers,
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
    return {
      status: response.status,
      setCookie: response.headers.get("set-cookie"),
      // Tests assert on the content, so a loose type here is fine.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      json: (await response.json()) as any,
    };
  }

  async function evalToken(profile: Record<string, unknown>): Promise<string> {
    return (await call("/api/eval/token", { body: profile })).json.token;
  }

  async function stop() {
    await new Promise((resolve) => server.close(resolve));
    await close();
  }

  return { db, call, evalToken, stop };
}
