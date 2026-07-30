import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    exclude: [...configDefaults.exclude, "src/test/**"],
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    maxWorkers: "60%",
    testTimeout: 15_000,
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
