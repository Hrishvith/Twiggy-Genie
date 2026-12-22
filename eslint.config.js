import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/",
      "**/dist/",
      "**/.next/",
      "**/next-env.d.ts",
      "twiggy_genie_v1/",
      ".pgdata/",
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    // A leading underscore marks a parameter that must exist but is not used.
    rules: { "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }] },
  },
  { files: ["apps/web/**/*.tsx"], ...reactHooks.configs.flat.recommended },
);
