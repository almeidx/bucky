import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

type VerifierModule = {
  inspectPackageMetadata(packageMetadata: unknown, failures: string[]): void;
  inspectWorkflowSource(path: string, content: string, failures: string[]): void;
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
      await writeNestedFile(
        join(root, ".github/workflows/ci.yml"),
        [
          "name: CI",
          "jobs:",
          "  linux:",
          "    steps:",
          "      - uses: pnpm/action-setup@v4",
          "        with:",
          "          version: 11.5.2",
          "      - uses: actions/setup-node@v6",
          "        with:",
          "          cache: pnpm",
          "      - run: pnpm install --frozen-lockfile",
          "      - run: pnpm run check",
          "",
        ].join("\n"),
      );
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

  it("accepts bare pnpm v11 declarations and exact pnpm workflow commands", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-pnpm-verifier-bare-v11-"));
    try {
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          packageManager: "pnpm@11",
          scripts: {
            bootstrap: "pnpm",
          },
        }),
      );
      await writeFile(join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
      await writeNestedFile(
        join(root, ".github/workflows/ci.yaml"),
        [
          "name: CI",
          "jobs:",
          "  linux:",
          "    steps:",
          "      - uses: pnpm/action-setup@v4",
          "        with:",
          "          version: 11",
          "      - run: pnpm",
          "",
        ].join("\n"),
      );

      const verifier = await loadVerifier();

      await expect(verifier.verifyPnpm(root)).resolves.toEqual({
        forbiddenLockfiles: [],
        packageManager: "pnpm@11",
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

  it("reports missing package manager metadata without requiring scripts", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectPackageMetadata({}, failures);
    verifier.inspectPackageMetadata(null, failures);

    expect(failures).toEqual([
      "packageManager must declare pnpm v11",
      "packageManager must declare pnpm v11",
    ]);
  });

  it("reports non-pnpm GitHub Actions workflow usage", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectWorkflowSource(
      ".github/workflows/ci.yml",
      [
        "name: CI",
        "jobs:",
        "  linux:",
        "    steps:",
        "      - uses: pnpm/action-setup@v3",
        "        with:",
        "          version: 10.9.0",
        "      - uses: actions/setup-node@v6",
        "        with:",
        "          cache: npm",
        "      - run: npm ci",
        "      - run: npx vite build",
        "      - run: |",
        "          yarn test",
        "          bun run build",
        "",
      ].join("\n"),
      failures,
    );

    expect(failures).toEqual([
      ".github/workflows/ci.yml:5 uses pnpm/action-setup@v3; expected @v4",
      ".github/workflows/ci.yml:5 must pin pnpm/action-setup to pnpm v11",
      ".github/workflows/ci.yml:10 uses npm cache instead of pnpm",
      ".github/workflows/ci.yml:11 uses npm instead of pnpm",
      ".github/workflows/ci.yml:12 uses npx instead of pnpm",
      ".github/workflows/ci.yml:14 uses yarn instead of pnpm",
      ".github/workflows/ci.yml:15 uses bun instead of pnpm",
    ]);
  });

  it("accepts commented action inputs and folded pnpm run blocks", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectWorkflowSource(
      ".github/workflows/ci.yml",
      [
        "name: CI",
        "jobs:",
        "  linux:",
        "    steps:",
        "      - uses: pnpm/action-setup@v4",
        "        with:",
        "          # keep this pinned to the project toolchain",
        "          version: '11.5.2'",
        "      - run: >",
        "          # comments in multiline blocks are not shell commands",
        "          ",
        "          pnpm run check",
        "      - name: after block",
        "        run: pnpm run coverage # allowed",
        "",
      ].join("\n"),
      failures,
    );

    expect(failures).toEqual([]);
  });

  it("reports quoted non-pnpm workflow caches", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectWorkflowSource(
      ".github/workflows/ci.yml",
      [
        "name: CI",
        "jobs:",
        "  linux:",
        "    steps:",
        "      - uses: pnpm/action-setup@v4",
        "        with:",
        "          version: 11.5.2",
        "      - uses: actions/setup-node@v6",
        "        with:",
        "          cache: 'yarn'",
        "",
      ].join("\n"),
      failures,
    );

    expect(failures).toEqual([".github/workflows/ci.yml:10 uses yarn cache instead of pnpm"]);
  });

  it("stops scanning pnpm action inputs at the next workflow step", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectWorkflowSource(
      ".github/workflows/ci.yml",
      [
        "name: CI",
        "jobs:",
        "  linux:",
        "    steps:",
        "      - uses: pnpm/action-setup@v4",
        "      - run: pnpm run check",
        "        with:",
        "          version: 11.5.2",
        "",
      ].join("\n"),
      failures,
    );

    expect(failures).toEqual([".github/workflows/ci.yml:5 must pin pnpm/action-setup to pnpm v11"]);
  });

  it("requires pnpm setup when workflows run pnpm commands", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectWorkflowSource(
      ".github/workflows/ci.yml",
      ["name: CI", "jobs:", "  linux:", "    steps:", "      - run: pnpm run check", ""].join("\n"),
      failures,
    );

    expect(failures).toEqual([
      ".github/workflows/ci.yml uses pnpm commands without pnpm/action-setup@v4",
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

  it("ignores non-workflow files in the workflow directory", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-pnpm-verifier-non-workflow-"));
    try {
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          packageManager: "pnpm@11.5.2",
          scripts: {},
        }),
      );
      await writeFile(join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
      await writeNestedFile(join(root, ".github/workflows/notes.txt"), "run: npm ci\n");

      const verifier = await loadVerifier();

      await expect(verifier.verifyPnpm(root)).resolves.toEqual({
        forbiddenLockfiles: [],
        packageManager: "pnpm@11.5.2",
      });
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("accepts projects without workflow files", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-pnpm-verifier-no-workflows-"));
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
      await writeFile(join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");

      const verifier = await loadVerifier();

      await expect(verifier.verifyPnpm(root)).resolves.toEqual({
        forbiddenLockfiles: [],
        packageManager: "pnpm@11.5.2",
      });
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("surfaces unreadable workflow directory failures", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-pnpm-verifier-workflow-error-"));
    try {
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          packageManager: "pnpm@11.5.2",
          scripts: {},
        }),
      );
      await writeFile(join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
      await writeNestedFile(join(root, ".github/workflows"), "not a directory\n");

      const verifier = await loadVerifier();

      await expect(verifier.verifyPnpm(root)).rejects.toMatchObject({ code: "ENOTDIR" });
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
