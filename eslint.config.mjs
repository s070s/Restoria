import { defineConfig, globalIgnores } from "eslint/config";
import nextPlugin from "@next/eslint-plugin-next";
import reactPlugin from "eslint-plugin-react";
import reactHooksPlugin from "eslint-plugin-react-hooks";
import importPlugin from "eslint-plugin-import";
import jsxA11yPlugin from "eslint-plugin-jsx-a11y";
import globals from "globals";
// eslint-config-next's own babel-based parser (next/dist/compiled/babel/eslint-parser),
// imported directly rather than via eslint-config-next's index/core-web-vitals/typescript
// entry points — all three unconditionally `require("typescript-eslint")` at load time,
// which hard-throws under TypeScript 7 ("typescript-eslint does not support TS 7.0",
// tracked at typescript-eslint/typescript-eslint#10940). This parser has no such
// dependency; it still parses .ts/.tsx syntax fine via the `next/babel` preset, so
// non-type-aware rules (react, react-hooks, import, jsx-a11y, @next/next) keep working.
// Cost: no @typescript-eslint plugin/rules until upstream adds TS7 support — `tsc --noEmit`
// remains the source of truth for actual type errors.
import nextParser from "eslint-config-next/parser";

const eslintConfig = defineConfig([
  {
    name: "next",
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    plugins: {
      react: reactPlugin,
      "react-hooks": reactHooksPlugin,
      import: importPlugin,
      "jsx-a11y": jsxA11yPlugin,
      "@next/next": nextPlugin,
    },
    languageOptions: {
      parser: nextParser,
      parserOptions: {
        requireConfigFile: false,
        sourceType: "module",
        allowImportExportEverywhere: true,
        babelOptions: {
          presets: ["next/babel"],
          caller: {
            supportsTopLevelAwait: true,
          },
        },
      },
      globals: { ...globals.browser, ...globals.node },
    },
    settings: {
      react: {
        version: "detect",
      },
      "import/resolver": {
        node: {
          extensions: [".js", ".jsx", ".ts", ".tsx"],
        },
        typescript: {
          alwaysTryTypes: true,
        },
      },
    },
    rules: {
      ...reactPlugin.configs.recommended.rules,
      ...reactHooksPlugin.configs.recommended.rules,
      ...nextPlugin.configs["core-web-vitals"].rules,
      "import/no-anonymous-default-export": "warn",
      "react/no-unknown-property": "off",
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",
      "jsx-a11y/alt-text": [
        "warn",
        {
          elements: ["img"],
          img: ["Image"],
        },
      ],
      "jsx-a11y/aria-props": "warn",
      "jsx-a11y/aria-proptypes": "warn",
      "jsx-a11y/aria-unsupported-elements": "warn",
      "jsx-a11y/role-has-required-aria-props": "warn",
      "jsx-a11y/role-supports-aria-props": "warn",
      "react/jsx-no-target-blank": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    // `wrangler dev` writes its bundled Worker here (git-ignored): generated code, not ours to lint.
    ".wrangler/**",
    // `npm run editor`'s own production build (git-ignored, src/lib/editor-mode.ts): generated code too.
    ".next-editor/**",
    // The local workspace (git-ignored): sites, their publishing working copies (data/repos/<slug> is a whole site repo), audit logs.
    "data/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
