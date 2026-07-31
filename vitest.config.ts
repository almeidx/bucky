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
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/test/**",
        "**/*.test.ts",
        "**/*.test.tsx",
        "**/*TestHarness*.{ts,tsx}",
        "**/*TestHelpers*.{ts,tsx}",
        "**/*Fixtures*.{ts,tsx}",
        "src/preload/e2eMock*.ts",
      ],
      thresholds: {
        branches: 93,
        functions: 95,
        lines: 95,
        statements: 95,
      },
    },
  },
});
