import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import process from "node:process";
import { describe, expect, it, vi } from "vitest";

type ReleaseVersionScript = {
  checkReleaseVersion(root?: string, expectedVersion?: string): Promise<string>;
  main(argv: string[]): Promise<void>;
  normalizeReleaseVersion(input: unknown): string;
  prepareReleaseVersion(root: string, inputVersion: string): Promise<string>;
  readReleaseMetadata(root?: string): Promise<unknown>;
};

async function createReleaseFixture(version = "0.1.0") {
  const root = await mkdtemp(join(tmpdir(), "bucky-release-version-"));
  await mkdir(join(root, "src/shared"), { recursive: true });
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({ name: "bucky-electron", version }, null, 2) + "\n",
  );
  await writeFile(
    join(root, "src/shared/constants.ts"),
    [
      'export const APP_ID = "dev.almeidx.bucky";',
      'export const APP_NAME = "Bucky";',
      `export const APP_VERSION = "${version}";`,
      "",
    ].join("\n"),
  );
  return root;
}

describe("release version script", () => {
  it("normalizes supported release version inputs", async () => {
    const script = await loadScript();

    expect(script.normalizeReleaseVersion(" v1.2.3-beta.1 ")).toBe("1.2.3-beta.1");
    expect(() => script.normalizeReleaseVersion(123)).toThrow(/must be a string/u);
  });

  it("updates package metadata and shared app constants", async () => {
    const script = await loadScript();
    const root = await createReleaseFixture();
    try {
      await expect(script.prepareReleaseVersion(root, "v1.2.3")).resolves.toBe("1.2.3");
      await expect(script.checkReleaseVersion(root, "1.2.3")).resolves.toBe("1.2.3");

      const packageJson = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as {
        version?: unknown;
      };
      const constants = await readFile(join(root, "src/shared/constants.ts"), "utf8");

      expect(packageJson.version).toBe("1.2.3");
      expect(constants).toContain('export const APP_VERSION = "1.2.3";');
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("rejects invalid versions and mismatched metadata", async () => {
    const script = await loadScript();
    const root = await createReleaseFixture();
    try {
      await expect(script.prepareReleaseVersion(root, "1.02.3")).rejects.toThrow(
        /must use SemVer/u,
      );
      await writeFile(
        join(root, "src/shared/constants.ts"),
        'export const APP_VERSION = "0.2.0";\n',
      );
      await expect(script.checkReleaseVersion(root)).rejects.toThrow(/does not match APP_VERSION/u);
      await writeFile(
        join(root, "src/shared/constants.ts"),
        'export const APP_VERSION = "0.1.0";\n',
      );
      await expect(script.checkReleaseVersion(root, "9.9.9")).rejects.toThrow(
        /Expected release version 9\.9\.9/u,
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("rejects malformed release metadata", async () => {
    const script = await loadScript();
    const root = await createReleaseFixture();
    try {
      await writeFile(join(root, "package.json"), JSON.stringify({ version: 42 }) + "\n");
      await expect(script.readReleaseMetadata(root)).rejects.toThrow(/string version/u);

      await writeFile(join(root, "package.json"), JSON.stringify({ version: "0.1.0" }) + "\n");
      await writeFile(join(root, "src/shared/constants.ts"), 'export const APP_NAME = "Bucky";\n');
      await expect(script.readReleaseMetadata(root)).rejects.toThrow(/must export APP_VERSION/u);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("rejects no-op release preparation states", async () => {
    const script = await loadScript();
    const root = await createReleaseFixture();
    try {
      await expect(script.prepareReleaseVersion(root, "0.1.0")).rejects.toThrow(/already 0\.1\.0/u);

      await writeFile(
        join(root, "src/shared/constants.ts"),
        [
          'export const APP_ID = "dev.almeidx.bucky";',
          'export const APP_NAME = "Bucky";',
          'export const APP_VERSION = "1.2.3";',
          "",
        ].join("\n"),
      );
      await expect(script.prepareReleaseVersion(root, "1.2.3")).rejects.toThrow(
        /Unable to update APP_VERSION/u,
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("dispatches release commands through the CLI entrypoint", async () => {
    const script = await loadScript();
    const root = await createReleaseFixture();
    const previousCwd = process.cwd();
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    try {
      process.chdir(root);

      await script.main(["print"]);
      await script.main(["check", "0.1.0"]);
      await script.main(["prepare", "0.2.0"]);
      await script.main(["check", "0.2.0"]);

      expect(log).toHaveBeenNthCalledWith(1, "0.1.0");
      expect(log).toHaveBeenNthCalledWith(2, "0.1.0");
      expect(log).toHaveBeenNthCalledWith(3, "0.2.0");
      expect(log).toHaveBeenNthCalledWith(4, "0.2.0");
      await expect(script.main(["unknown"])).rejects.toThrow(/Usage: release-version/u);
    } finally {
      process.chdir(previousCwd);
      log.mockRestore();
      await rm(root, { force: true, recursive: true });
    }
  });
});

async function loadScript(): Promise<ReleaseVersionScript> {
  return (await import(
    new URL("../../../scripts/release-version.mjs", import.meta.url).href
  )) as ReleaseVersionScript;
}
