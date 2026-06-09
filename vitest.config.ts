import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    coverage: {
      reporter: ["text", "html"],
      thresholds: {
        branches: 55,
        functions: 75,
        lines: 75,
        statements: 75,
      },
    },
  },
});
