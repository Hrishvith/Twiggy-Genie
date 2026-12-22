/**
 * The HTTP client used by the contract tests.
 *
 * Normally plain fetch over the network. For local runs each test server listens on a named pipe
 * (Windows) or Unix socket under a made-up host name, and requests to that host go through the
 * pipe. Reason: some antivirus products (Avast, for one) rewrite HTTP responses on paths ending in
 * /mcp and corrupt them. The server code is identical either way; only the wire changes.
 */
import { Agent, fetch as undiciFetch } from "undici";

const socketsByHost = new Map<string, Agent>();

/** Requests to http://<host>/... go through this socket from now on. */
export function routeHostToSocket(host: string, socketPath: string) {
  socketsByHost.set(host, new Agent({ connect: { socketPath } }));
}

export const httpFetch: typeof fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input.toString());
  const dispatcher = socketsByHost.get(url.host);
  if (!dispatcher) return fetch(input, init);
  return undiciFetch(url, { ...(init as object), dispatcher }) as unknown as Promise<Response>;
};
