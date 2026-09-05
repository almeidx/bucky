import { configDefaults, defineConfig } from "vitest/config";

// Files that vi.mock renderer modules need an isolated module registry: with a
// shared registry, previously cached importers stay linked to the real module
// and the mock silently never applies. Add any new vi.mock-using renderer test
// file here.
const moduleMockingRendererTests = [
  "src/renderer/src/components/app/AppShell.test.tsx",
  "src/renderer/src/components/app/appRenderIsolation.test.tsx",
  "src/renderer/src/components/app/AppWorkspace.test.tsx",
  "src/renderer/src/components/app/appOverlays.test.tsx",
  "src/renderer/src/components/browser/object-table/useObjectTableRenderModel.test.tsx",
  "src/renderer/src/components/workspace/workspaceRenderIsolation.test.tsx",
  "src/renderer/src/components/browser/object-table/useObjectTableVirtualizer.test.tsx",
  "src/renderer/src/components/transfers/useDownloadActions.test.tsx",
];

export default defineConfig({
  test: {
    // Vitest 5 inline projects inherit these options and share the Vite server.
    environment: "node",
    exclude: [...configDefaults.exclude, "src/test/**"],
    ...(process.env.CI ? {} : { maxWorkers: "60%" as const }),
    testTimeout: 30_000,
    projects: [
      {
        test: {
          name: "renderer",
          include: ["src/renderer/**/*.test.ts", "src/renderer/**/*.test.tsx"],
          // Arrays append to the root options; don't repeat the common exclusions.
          exclude: moduleMockingRendererTests,
          pool: "threads",
          isolate: false,
          setupFiles: ["./src/renderer/src/test/rendererTestSetup.ts"],
        },
      },
      {
        test: {
          name: "renderer-mocked",
          include: moduleMockingRendererTests,
          pool: "threads",
          isolate: true,
          setupFiles: ["./src/renderer/src/test/rendererTestSetup.ts"],
        },
      },
      {
        test: {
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
        "**/*TestUtils*.{ts,tsx}",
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
