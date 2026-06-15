import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";

type ReleaseVersionScript = {
  checkReleaseVersion(root?: string, expectedVersion?: string): Promise<string>;
  prepareReleaseVersion(root: string, inputVersion: string): Promise<string>;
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
      'export const APP_ID = "dev.bucky.browser";',
      'export const APP_NAME = "Bucky";',
      `export const APP_VERSION = "${version}";`,
      "",
    ].join("\n"),
  );
  return root;
}

describe("release version script", () => {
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
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});

async function loadScript(): Promise<ReleaseVersionScript> {
  return (await import(
    new URL("../../scripts/release-version.mjs", import.meta.url).href
  )) as ReleaseVersionScript;
}
