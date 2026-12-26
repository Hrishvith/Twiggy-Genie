/**
 * Vitest global setup for the contract tests. With CONTRACT_BASE_URL set (e.g. the live
 * deployment) nothing is needed. Otherwise this starts a throwaway, seeded Postgres; the API
 * servers themselves are started by local-servers.ts inside the test worker.
 * (Servers started here, in Vitest's main process, sent corrupted HTTP responses to the workers.)
 */
import setupTestDatabase from "@twiggy/api/test-database";

export default async function setup() {
  if (process.env.CONTRACT_BASE_URL) return;
  return setupTestDatabase();
}
