import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

type LicenseVerifierModule = {
  inspectGplV3Text(content: string, label: string, failures: string[]): void;
  inspectPackageLicense(packageMetadata: unknown, failures: string[]): void;
  verifyLicense(root?: string): Promise<{ license: string }>;
};

describe("license verifier script", () => {
  it("accepts GPL-3.0-only package metadata and full GPLv3 text", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-license-verifier-"));
    try {
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          license: "GPL-3.0-only",
          build: {
            files: ["dist/**/*", "package.json", "LICENSE"],
          },
        }),
      );
      await writeFile(join(root, "LICENSE"), fullGplV3Text());

      const verifier = await loadVerifier();

      await expect(verifier.verifyLicense(root)).resolves.toEqual({ license: "GPL-3.0-only" });
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("reports license metadata drift and omitted packaged license files", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectPackageLicense(
      {
        license: "MIT",
        build: {
          files: ["dist/**/*", "package.json"],
        },
      },
      failures,
    );

    expect(failures).toEqual([
      "package.json license must be GPL-3.0-only (found MIT)",
      "electron-builder build.files must include LICENSE",
    ]);
  });

  it("reports malformed license metadata without echoing non-string values", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectPackageLicense(
      {
        license: 42,
        build: {
          files: "LICENSE",
        },
      },
      failures,
    );

    expect(failures).toEqual(["package.json license must be GPL-3.0-only"]);
  });

  it("reports incomplete GPLv3 license text", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectGplV3Text(
      "GNU GENERAL PUBLIC LICENSE\nVersion 3, 29 June 2007",
      "LICENSE",
      failures,
    );

    expect(failures).toEqual([
      "LICENSE does not contain the full GPLv3 text",
      "LICENSE is missing GPLv3 marker: TERMS AND CONDITIONS",
      "LICENSE is missing GPLv3 marker: END OF TERMS AND CONDITIONS",
      "LICENSE is missing GPLv3 marker: How to Apply These Terms to Your New Programs",
    ]);
  });

  it("fails when LICENSE is missing", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-license-verifier-missing-"));
    try {
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          license: "GPL-3.0-only",
        }),
      );

      const verifier = await loadVerifier();

      await expect(verifier.verifyLicense(root)).rejects.toThrow("Unable to inspect LICENSE:");
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("reports non-Error LICENSE read failures", async () => {
    vi.resetModules();
    vi.doMock("node:fs/promises", () => ({
      readFile: vi.fn<(path: string) => Promise<string>>(async (path: string) => {
        if (path.endsWith("package.json")) {
          return JSON.stringify({ license: "GPL-3.0-only" });
        }
        throw "permission denied";
      }),
    }));
    try {
      const verifier = (await import(
        new URL("../../scripts/verify-license.mjs?non-error-license-read", import.meta.url).href
      )) as LicenseVerifierModule;

      await expect(verifier.verifyLicense("/mock-project")).rejects.toThrow(
        "Unable to inspect LICENSE: permission denied",
      );
    } finally {
      vi.doUnmock("node:fs/promises");
      vi.resetModules();
    }
  });
});

function fullGplV3Text(): string {
  return [
    "GNU GENERAL PUBLIC LICENSE\nVersion 3, 29 June 2007",
    "TERMS AND CONDITIONS",
    "END OF TERMS AND CONDITIONS",
    "How to Apply These Terms to Your New Programs",
    "x".repeat(30_000),
  ].join("\n\n");
}

async function loadVerifier(): Promise<LicenseVerifierModule> {
  return (await import(
    new URL("../../scripts/verify-license.mjs", import.meta.url).href
  )) as LicenseVerifierModule;
}
