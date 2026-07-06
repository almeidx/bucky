import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

type NamingVerifierModule = {
  inspectNamingSource(path: string, content: string, failures: string[]): void;
  isIgnoredDirectory(root: string, path: string): boolean;
  verifyNaming(root?: string): Promise<string[]>;
};

describe("naming verifier script", () => {
  it("accepts generic source text and ignores generated output", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-naming-clean-"));
    try {
      await writeNestedFile(join(root, "src", "main", "index.ts"), "const word = 'atomic';\n");
      await writeNestedFile(join(root, "LICENSE"), "Generic project license text.\n");
      await writeNestedFile(join(root, "README.md"), "Use example-backups for fixtures.\n");
      await writeNestedFile(join(root, "assets", "logo.png"), `${forbiddenFixtureName()}\n`);
      await writeNestedFile(
        join(root, "node_modules", "fixture.js"),
        `${forbiddenFixtureName()}\n`,
      );
      await writeNestedFile(join(root, "coverage", "fixture.html"), `${forbiddenFixtureName()}\n`);

      const verifier = await loadVerifier();

      await expect(verifier.verifyNaming(root)).resolves.toEqual([
        "LICENSE",
        "README.md",
        "src/main/index.ts",
      ]);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("reports standalone forbidden fixture names", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-naming-fail-"));
    try {
      await writeNestedFile(
        join(root, "src", "fixtures.ts"),
        `const bucket = "${forbiddenFixtureName()}-backups";\n`,
      );
      await writeNestedFile(
        join(root, "docs", "fixture.md"),
        `Provider: ${upperForbiddenName()}\n`,
      );

      const verifier = await loadVerifier();

      await expect(verifier.verifyNaming(root)).rejects.toThrow(
        [
          "docs/fixture.md:1 uses a forbidden fixture name; use generic names",
          "src/fixtures.ts:1 uses a forbidden fixture name; use generic names",
        ].join("\n"),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("keeps token-boundary matching out of ordinary words", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectNamingSource("src/example.ts", "const policy = 'atomic updates';\n", failures);

    expect(failures).toEqual([]);
  });

  it("does not ignore the selected project root even when its basename is ignored", async () => {
    const parent = await mkdtemp(join(tmpdir(), "bucky-naming-root-"));
    const root = join(parent, "coverage");
    try {
      await writeNestedFile(join(root, "source.ts"), "export const fixture = 'generic';\n");
      await writeNestedFile(join(root, "dist", "generated.ts"), `${forbiddenFixtureName()}\n`);
      const verifier = await loadVerifier();

      expect(verifier.isIgnoredDirectory(root, root)).toBe(false);
      expect(verifier.isIgnoredDirectory(root, join(root, "dist"))).toBe(true);
      await expect(verifier.verifyNaming(root)).resolves.toEqual(["source.ts"]);
    } finally {
      await rm(parent, { force: true, recursive: true });
    }
  });
});

async function writeNestedFile(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}

function forbiddenFixtureName(): string {
  return Buffer.from("dG9taQ==", "base64").toString("utf8");
}

function upperForbiddenName(): string {
  return forbiddenFixtureName().toUpperCase();
}

async function loadVerifier(): Promise<NamingVerifierModule> {
  return (await import(
    new URL("../../../scripts/verify-naming.mjs", import.meta.url).href
  )) as NamingVerifierModule;
}
