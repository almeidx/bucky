import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

type CleanerModule = {
  cleanAppImageArtifacts(root?: string): Promise<string[]>;
  listAppImageArtifacts(root?: string): Promise<string[]>;
};

describe("AppImage packaging scripts", () => {
  it("treats a missing release directory as already clean", async () => {
    const cleaner = await loadCleaner();
    const root = await mkdtemp(join(tmpdir(), "bucky-appimage-clean-empty-"));
    try {
      await expect(cleaner.listAppImageArtifacts(root)).resolves.toEqual([]);
      await expect(cleaner.cleanAppImageArtifacts(root)).resolves.toEqual([]);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("surfaces unexpected release directory read failures", async () => {
    const cleaner = await loadCleaner();
    const root = await mkdtemp(join(tmpdir(), "bucky-appimage-clean-invalid-"));
    try {
      await writeFile(join(root, "release"), "not a directory\n");

      await expect(cleaner.listAppImageArtifacts(root)).rejects.toMatchObject({
        code: "ENOTDIR",
      });
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("cleans only top-level AppImage artifacts before packaging", async () => {
    const cleaner = await loadCleaner();
    const root = await mkdtemp(join(tmpdir(), "bucky-appimage-clean-"));
    const releaseDir = join(root, "release");
    const staleArtifact = join(releaseDir, "Bucky-0.1.0.AppImage");
    const currentArtifact = join(releaseDir, "Bucky-0.1.0-x86_64.AppImage");
    const notesFile = join(releaseDir, "notes.txt");
    const nestedDirectory = join(releaseDir, "directory.AppImage");
    try {
      await mkdir(nestedDirectory, { recursive: true });
      await writeFile(staleArtifact, "stale\n");
      await writeFile(currentArtifact, "current\n");
      await writeFile(notesFile, "keep\n");

      await expect(cleaner.listAppImageArtifacts(root)).resolves.toEqual([
        currentArtifact,
        staleArtifact,
      ]);
      await expect(cleaner.cleanAppImageArtifacts(root)).resolves.toEqual([
        currentArtifact,
        staleArtifact,
      ]);

      await expect(stat(staleArtifact)).rejects.toMatchObject({ code: "ENOENT" });
      await expect(stat(currentArtifact)).rejects.toMatchObject({ code: "ENOENT" });
      await expect(stat(notesFile)).resolves.toMatchObject({ size: 5 });
      await expect(stat(nestedDirectory)).resolves.toMatchObject({
        isDirectory: expect.any(Function),
      });
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("runs cleanup before electron-builder in the prepared AppImage package script", async () => {
    const packageMetadata = JSON.parse(
      await readFile(new URL("../../../package.json", import.meta.url), "utf8"),
    );

    expect(packageMetadata.scripts["package:appimage:prepared"]).toBe(
      "node scripts/clean-appimage-artifacts.mjs && electron-builder --linux AppImage --publish never",
    );
  });
});

async function loadCleaner(): Promise<CleanerModule> {
  return (await import(
    new URL("../../../scripts/clean-appimage-artifacts.mjs", import.meta.url).href
  )) as CleanerModule;
}
