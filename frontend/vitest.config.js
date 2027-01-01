import { defineConfig } from "vitest/config";

// Unit tests for everything in src/. The smoke test of the built bundle
// (scripts/dist.smoke.test.js) runs separately via `npm run test:dist`.
// Coverage thresholds are enforced by `npm run test:coverage` (used in CI)
// so a change that adds untested code fails the build.
export default defineConfig({
  test: {
    include: ["src/**/*.test.js"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.js"],
      exclude: ["src/**/*.test.js", "src/**/*.fixture.js"],
      reporter: ["text", "lcov", "json-summary"],
      thresholds: {
        statements: 100,
        lines: 100,
        functions: 100,
        branches: 98,
      },
    },
  },
});
