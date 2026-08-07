import { configDefaults, defineConfig } from "vitest/config";

const sharedTestOptions = {
  environment: "node" as const,
  exclude: [...configDefaults.exclude, "src/test/**"],
  ...(process.env.CI ? {} : { maxWorkers: "60%" as const }),
  testTimeout: 30_000,
};

export default defineConfig({
  test: {
    ...sharedTestOptions,
    projects: [
      {
        test: {
          ...sharedTestOptions,
          name: "renderer",
          include: ["src/renderer/**/*.test.ts", "src/renderer/**/*.test.tsx"],
          pool: "threads",
          setupFiles: ["./src/renderer/src/test/domEnvironmentPolyfills.ts"],
        },
      },
      {
        test: {
          ...sharedTestOptions,
          name: "node",
          include: ["src/main/**/*.test.ts", "src/preload/**/*.test.ts", "src/shared/**/*.test.ts"],
          pool: "forks",
        },
      },
    ],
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
