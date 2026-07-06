import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadVerifier, writePackage } from "./appImageVerifierScriptTestHarness.js";

describe("AppImage verifier packaged dependency graph", () => {
  it("accepts packaged dependencies resolved from the app node_modules tree", async () => {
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
          "shared-runtime": "1.0.0",
        },
      });
      await writePackage(join(appDir, "node_modules/shared-runtime"), {
        name: "shared-runtime",
      });

      await verifier.requirePackagedDependencyGraph(appDir, failures);
    } finally {
      await rm(appDir, { force: true, recursive: true });
    }

    expect(failures).toEqual([]);
  });

  it("walks scoped packaged dependency manifests", async () => {
    const verifier = await loadVerifier();
    const appDir = await mkdtemp(join(tmpdir(), "bucky-appimage-verifier-"));
    const failures: string[] = [];
    try {
      await writePackage(appDir, {
        name: "packaged-app",
        dependencies: {
          "@scope/runtime": "1.0.0",
        },
      });
      await writePackage(join(appDir, "node_modules/@scope/runtime"), {
        name: "@scope/runtime",
        dependencies: {
          "shared-runtime": "1.0.0",
        },
      });
      await writePackage(join(appDir, "node_modules/shared-runtime"), {
        name: "shared-runtime",
      });
      await writeFile(join(appDir, "node_modules/not-a-package.txt"), "ignored\n");
      await writePackage(join(appDir, "node_modules/.pnpm/hidden-runtime"), {
        name: "hidden-runtime",
        dependencies: {
          "missing-hidden-runtime": "1.0.0",
        },
      });
      await mkdir(join(appDir, "node_modules/@ignored/not-a-package"), { recursive: true });
      await writeFile(join(appDir, "node_modules/@ignored/readme.txt"), "ignored\n");

      await verifier.requirePackagedDependencyGraph(appDir, failures);
    } finally {
      await rm(appDir, { force: true, recursive: true });
    }

    expect(failures).toEqual([]);
  });

  it("accepts dependencies satisfied by Node builtins", async () => {
    const verifier = await loadVerifier();
    const appDir = await mkdtemp(join(tmpdir(), "bucky-appimage-verifier-"));
    const failures: string[] = [];
    try {
      await writePackage(appDir, {
        name: "packaged-app",
        dependencies: {
          "builtin-consumer": "1.0.0",
        },
      });
      await writePackage(join(appDir, "node_modules/builtin-consumer"), {
        name: "builtin-consumer",
        dependencies: {
          buffer: "5.0.0",
        },
      });

      await verifier.requirePackagedDependencyGraph(appDir, failures);
    } finally {
      await rm(appDir, { force: true, recursive: true });
    }

    expect(failures).toEqual([]);
  });

  it("stops relative packaged dependency resolution at the filesystem root guard", async () => {
    const verifier = await loadVerifier();
    const appDir = await mkdtemp(join(tmpdir(), "bucky-appimage-verifier-relative-"));
    const previousCwd = process.cwd();
    const failures: string[] = [];
    try {
      process.chdir(appDir);
      await writePackage(".", {
        name: "packaged-app",
        dependencies: {
          "root-runtime": "1.0.0",
        },
      });
      await writePackage(join("node_modules", "root-runtime"), {
        name: "root-runtime",
        dependencies: {
          "missing-runtime": "1.0.0",
        },
      });

      await verifier.requirePackagedDependencyGraph("", failures);
    } finally {
      process.chdir(previousCwd);
      await rm(appDir, { force: true, recursive: true });
    }

    expect(failures).toEqual([
      "packaged app.asar dependency root-runtime is missing missing-runtime",
    ]);
  });
});
