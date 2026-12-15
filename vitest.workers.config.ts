import { cloudflareTest } from "@cloudflare/vitest-pool-workers";
import { defineConfig } from "vitest/config";

// The pool pins an older workerd than wrangler.jsonc targets, so tests run on its newest supported date.
const POOL_COMPATIBILITY_DATE = "2026-08-22";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: { compatibilityDate: POOL_COMPATIBILITY_DATE },
    }),
  ],
  test: {
    include: ["test/workers/**/*.test.ts"],
  },
});
