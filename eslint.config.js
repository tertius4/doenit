import js from "@eslint/js";
import ts from "typescript-eslint";
import svelte from "eslint-plugin-svelte";
import prettier from "eslint-config-prettier";
import globals from "globals";

export default ts.config(
  {
    ignores: [
      "node_modules",
      "build",
      ".svelte-kit",
      ".firebase",
      "android",
      "ios",
      "app-output",
      "functions",
      "static",
      "assets",
      "icons",
      "docs",
    ],
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  ...svelte.configs["flat/recommended"],
  prettier,
  ...svelte.configs["flat/prettier"],
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      // TypeScript already checks undefined names (incl. the global DB/Domain namespaces).
      "no-undef": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/ban-ts-comment": "off",
      "@typescript-eslint/no-unused-expressions": ["error", { allowShortCircuit: true, allowTernary: true }],
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none", ignoreRestSiblings: true },
      ],
      // The app is a static SPA that navigates with goto() and plain hrefs, without the resolve() helper.
      "svelte/no-navigation-without-resolve": "off",
      // Date/Map/Set are used as plain values here, not as reactive state.
      "svelte/prefer-svelte-reactivity": "off",
      "svelte/require-each-key": "off",
      // The 100vh line is the fallback for browsers without 100dvh.
      "svelte/no-dupe-style-properties": "off",
      // svelte-check already reports state_referenced_locally, so those ignores are needed.
      "svelte/no-unused-svelte-ignore": "off",
    },
  },
  {
    // A bare `value;` inside $effect is how a dependency is tracked.
    files: ["**/*.svelte", "**/*.svelte.ts", "**/*.svelte.js"],
    rules: { "@typescript-eslint/no-unused-expressions": "off" },
  },
  {
    files: ["**/*.svelte", "**/*.svelte.ts", "**/*.svelte.js"],
    languageOptions: { parserOptions: { parser: ts.parser } },
  },
);
