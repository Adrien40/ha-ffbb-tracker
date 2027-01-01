import { defineConfig } from "vitest/config";

// Smoke test of the built bundle (../custom_components/ffbb_tracker/www/ha-ffbb-tracker-card.js),
// the file that users actually load. Run it after `npm run build`: `npm run test:dist`.
export default defineConfig({
  server: {
    fs: {
      allow: [".."],
    },
  },
  test: {
    include: ["scripts/dist.smoke.test.js"],
    environment: "happy-dom",
  },
});
