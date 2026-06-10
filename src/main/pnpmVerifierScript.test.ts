import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

type VerifierModule = {
  inspectPackageMetadata(packageMetadata: unknown, failures: string[]): void;
  verifyPnpm(root?: string): Promise<{ forbiddenLockfiles: string[]; packageManager: string }>;
};

describe("pnpm verifier script", () => {
  it("accepts pnpm v11 package metadata and ignores generated output lockfiles", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-pnpm-verifier-"));
    try {
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          packageManager: "pnpm@11.5.2",
          scripts: {
            check: "pnpm run verify:pnpm && pnpm test",
            lint: "pnpm exec oxlint src",
          },
        }),
      );
      await writeFile(join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
      await writeNestedFile(join(root, "node_modules/package-lock.json"), "ignored\n");
      await writeNestedFile(join(root, "dist/yarn.lock"), "ignored\n");
      await writeNestedFile(join(root, "release/bun.lockb"), "ignored\n");

      const verifier = await loadVerifier();

      await expect(verifier.verifyPnpm(root)).resolves.toEqual({
        forbiddenLockfiles: [],
        packageManager: "pnpm@11.5.2",
      });
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("reports non-pnpm v11 metadata and package scripts", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectPackageMetadata(
      {
        packageManager: "npm@11.0.0",
        scripts: {
          install: "npm install",
          preview: "yarn vite preview",
          compile: "bun run build",
          helper: "node scripts/read-npm-config.mjs",
          malformed: 42,
        },
      },
      failures,
    );

    expect(failures).toEqual([
      "packageManager must declare pnpm v11 (found npm@11.0.0)",
      "scripts.install uses npm instead of pnpm",
      "scripts.preview uses yarn instead of pnpm",
      "scripts.compile uses bun instead of pnpm",
      "scripts.malformed must be a string",
    ]);
  });

  it("fails when pnpm-lock is missing or non-pnpm lockfiles are present", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-pnpm-verifier-fail-"));
    try {
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          packageManager: "pnpm@11.5.2",
          scripts: {
            check: "pnpm test",
          },
        }),
      );
      await writeFile(join(root, "package-lock.json"), "forbidden\n");
      await writeNestedFile(join(root, "packages/app/yarn.lock"), "forbidden\n");

      const verifier = await loadVerifier();

      await expect(verifier.verifyPnpm(root)).rejects.toThrow(
        [
          "pnpm-lock.yaml is required",
          "package-lock.json is blocked: non-pnpm lockfile",
          "packages/app/yarn.lock is blocked: non-pnpm lockfile",
        ].join("\n"),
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
    new URL("../../scripts/verify-pnpm.mjs", import.meta.url).href
  )) as VerifierModule;
}
