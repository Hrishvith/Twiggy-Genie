import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/node_modules/", "**/dist/", "twiggy_genie_v1/", ".pgdata/"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    // A leading underscore marks a parameter that must exist but is not used.
    rules: { "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }] },
  },
);
