import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: "./src/contract-setup.ts",
    testTimeout: 30_000,
    hookTimeout: 90_000,
  },
});
