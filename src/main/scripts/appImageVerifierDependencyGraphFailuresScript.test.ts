import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadVerifier, writePackage } from "./appImageVerifierScriptTestHarness.js";

describe("AppImage verifier packaged dependency graph failures", () => {
  it("reports missing non-optional packaged dependencies", async () => {
    const verifier = await loadVerifier();
    const appDir = await mkdtemp(join(tmpdir(), "bucky-appimage-verifier-"));
    const failures: string[] = [];
    try {
      await writePackage(appDir, {
        name: "packaged-app",
        dependencies: {
          "root-runtime": "1.0.0",
        },
      });
      await writePackage(join(appDir, "node_modules/root-runtime"), {
        name: "root-runtime",
        dependencies: {
          "missing-runtime": "1.0.0",
        },
      });
      await writePackage(join(appDir, "node_modules/optional-runtime"), {
        name: "optional-runtime",
        optionalDependencies: {
          "missing-native": "1.0.0",
        },
      });

      await verifier.requirePackagedDependencyGraph(appDir, failures);
    } finally {
      await rm(appDir, { force: true, recursive: true });
    }

    expect(failures).toEqual([
      "packaged app.asar dependency root-runtime is missing missing-runtime",
    ]);
  });

  it("falls back to package directories when packaged manifests omit names", async () => {
    const verifier = await loadVerifier();
    const appDir = await mkdtemp(join(tmpdir(), "bucky-appimage-verifier-"));
    const failures: string[] = [];
    try {
      await writePackage(appDir, {
        name: "packaged-app",
        dependencies: {
          "unnamed-runtime": "1.0.0",
        },
      });
      await writePackage(join(appDir, "node_modules/unnamed-runtime"), {
        dependencies: {
          "missing-runtime": "1.0.0",
        },
      });

      await verifier.requirePackagedDependencyGraph(appDir, failures);
    } finally {
      await rm(appDir, { force: true, recursive: true });
    }

    expect(failures).toEqual([
      `packaged app.asar dependency ${join(
        appDir,
        "node_modules/unnamed-runtime",
      )} is missing missing-runtime`,
    ]);
  });
});
