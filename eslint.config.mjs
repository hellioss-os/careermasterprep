import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const config = [
  { ignores: [".next/**", ".claude/**", "node_modules/**", "playwright-report/**", "test-results/**", "next-env.d.ts", "public/sw.js"] },
  ...next,
  ...ts,
  { rules: { "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }] } },
  {
    files: ["src/**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXOpeningElement[name.name='form']:not(:has(> JSXAttribute[name.name='method']))",
          message: 'Set method="post", or method="get" for a search. Without it, a click before the page script loads puts what was typed, passwords included, in the address.',
        },
      ],
    },
  },
];

export default config;
