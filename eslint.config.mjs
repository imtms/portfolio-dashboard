import { defineConfig } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

const FORBIDDEN_PUBLIC_SECRETS =
  "^NEXT_PUBLIC_(CRON_SECRET|ACCESS_TOKEN|AUTH_API_ENDPOINT|HOLDINGS_API_ENDPOINT|PERFORMANCE_API_ENDPOINT|WECHAT_APP_SECRET)$";

export default defineConfig([
  ...nextVitals,
  {
    files: ["src/**/*.{js,jsx,mjs}", "scripts/**/*.{js,mjs}", "tests/**/*.{js,mjs}"],
    rules: {
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true }],
      "no-restricted-syntax": [
        "error",
        {
          selector: `MemberExpression[object.object.name='process'][object.property.name='env'][property.name=/${FORBIDDEN_PUBLIC_SECRETS}/]`,
          message: "Never expose server-only credentials or endpoints via NEXT_PUBLIC_ environment variables.",
        },
        {
          selector: `MemberExpression[object.object.name='process'][object.property.name='env'][property.value=/${FORBIDDEN_PUBLIC_SECRETS}/]`,
          message: "Never expose server-only credentials or endpoints via NEXT_PUBLIC_ environment variables.",
        },
      ],
    },
  },
]);
