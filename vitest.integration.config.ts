import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    disableConsoleIntercept: true,
    environment: "node",
    include: ["src/test/**/*.test.ts"],
    testTimeout: 15_000,
  },
});
