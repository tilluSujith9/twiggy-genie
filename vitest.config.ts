import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: { environment: "node", testTimeout: 30000,
    hookTimeout: 60000,
    // The sample data has time-of-day traps, so tests check opening hours; production follows is_open.
    env: { ENFORCE_OPEN_HOURS: "true" }, include: ["tests/**/*.test.ts"] },
});
