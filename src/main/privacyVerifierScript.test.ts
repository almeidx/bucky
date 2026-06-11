import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

type VerifierModule = {
  inspectPackageMetadata(packageMetadata: unknown, failures: string[]): void;
  inspectProductionSource(path: string, content: string, failures: string[]): void;
  verifyNoTelemetry(root?: string): Promise<{ inspectedFiles: number }>;
};

describe("privacy verifier script", () => {
  it("accepts package metadata and production source without telemetry paths", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectPackageMetadata(
      {
        dependencies: {
          electron: "^42.0.0",
          react: "^19.0.0",
        },
      },
      failures,
    );
    verifier.inspectProductionSource(
      "src/main/crashHandling.ts",
      "logger.crash(error).then(showLocalDialog);",
      failures,
    );

    expect(failures).toEqual([]);
  });

  it("reports telemetry and crash upload dependencies", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectPackageMetadata(
      {
        dependencies: {
          "@sentry/electron": "^6.0.0",
          "posthog-js": "^2.0.0",
        },
        devDependencies: {
          newrelic: "^12.0.0",
        },
        optionalDependencies: {
          "datadog-metrics": "^1.0.0",
        },
      },
      failures,
    );

    expect(failures).toEqual([
      "dependencies.@sentry/electron is blocked: Sentry crash or telemetry SDK",
      "dependencies.posthog-js is blocked: PostHog telemetry SDK",
      "devDependencies.newrelic is blocked: New Relic telemetry SDK",
      "optionalDependencies.datadog-metrics is blocked: Datadog telemetry SDK",
    ]);
  });

  it("reports production source crash upload paths", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectProductionSource(
      "src/main/index.ts",
      [
        "crashReporter.start({",
        "  submitURL: 'https://crashes.example.test',",
        "  uploadToServer: true,",
        "});",
        "crashReporter.setUploadToServer(true);",
      ].join("\n"),
      failures,
    );

    expect(failures).toEqual([
      "src/main/index.ts is blocked: starts Electron crashReporter",
      "src/main/index.ts is blocked: enables Electron crash uploads",
      "src/main/index.ts is blocked: enables crash report uploads",
      "src/main/index.ts is blocked: defines a crash report upload URL",
    ]);
  });

  it("reports production source telemetry and analytics paths while allowing local diagnostics", async () => {
    const verifier = await loadVerifier();
    const allowedFailures: string[] = [];
    const blockedFailures: string[] = [];

    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        'const title = "Diagnostics";',
        'const crash = "Local redacted crash log";',
        "logger.warn('local diagnostic only');",
      ].join("\n"),
      allowedFailures,
    );
    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        "sendTelemetry({ event: 'preview-opened' });",
        "analytics.track('connection-created');",
        "navigator.sendBeacon('/metrics', payload);",
        '<button aria-label="Enable telemetry">Enable telemetry</button>',
        'const usage = "Usage analytics";',
      ].join("\n"),
      blockedFailures,
    );

    expect(allowedFailures).toEqual([]);
    expect(blockedFailures).toEqual([
      "src/renderer/src/App.tsx is blocked: sends telemetry or analytics events",
      "src/renderer/src/App.tsx is blocked: sends telemetry or analytics events",
      "src/renderer/src/App.tsx is blocked: uses browser beacon telemetry transport",
      "src/renderer/src/App.tsx is blocked: user-facing telemetry or crash upload UI",
    ]);
  });

  it("scans production source while ignoring tests", async () => {
    const verifier = await loadVerifier();
    const root = await mkdtemp(join(tmpdir(), "bucky-privacy-verifier-"));
    try {
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          dependencies: {
            electron: "^42.0.0",
          },
        }),
      );
      await writeNestedFile(join(root, "src/main/index.ts"), "logger.warn('local only');");
      await writeNestedFile(
        join(root, "src/main/index.test.ts"),
        "crashReporter.start({ submitURL: 'https://example.test', uploadToServer: true });",
      );

      await expect(verifier.verifyNoTelemetry(root)).resolves.toEqual({ inspectedFiles: 1 });
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("fails when nested production source introduces crash uploads", async () => {
    const verifier = await loadVerifier();
    const root = await mkdtemp(join(tmpdir(), "bucky-privacy-verifier-fail-"));
    try {
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          dependencies: {
            electron: "^42.0.0",
          },
        }),
      );
      await writeNestedFile(join(root, "src/main/nested/telemetry.ts"), "crashReporter.start({});");
      await writeNestedFile(join(root, "src/main/notes.md"), "submitURL: docs-only");

      await expect(verifier.verifyNoTelemetry(root)).rejects.toThrow(
        "src/main/nested/telemetry.ts is blocked: starts Electron crashReporter",
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});

async function writeNestedFile(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}

async function loadVerifier(): Promise<VerifierModule> {
  return (await import(
    new URL("../../scripts/verify-no-telemetry.mjs", import.meta.url).href
  )) as VerifierModule;
}
