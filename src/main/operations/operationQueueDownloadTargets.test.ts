import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveDownloadTarget } from "./operationQueueDownloadTargets.js";

describe("operationQueueDownloadTargets", () => {
  it("projects object keys into local paths while stripping the requested prefix", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-target-strip-"));
    try {
      await expect(
        resolveDownloadTarget(
          root,
          "configs/nested/file.txt",
          "configs/",
          "overwrite",
          "directory",
        ),
      ).resolves.toEqual({
        status: "download",
        path: join(root, "nested", "file.txt"),
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("preserves a preferred retry destination when it remains available", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-target-preferred-"));
    try {
      const preferred = join(root, "file (1).txt");
      await expect(
        resolveDownloadTarget(root, "file.txt", "", "rename", "directory", preferred),
      ).resolves.toEqual({ status: "download", path: preferred });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("resolves local conflict policies without reading provider bodies", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-target-conflict-"));
    try {
      await writeFile(join(root, "file.txt"), "local");
      await expect(
        resolveDownloadTarget(root, "file.txt", "", "skip", "directory"),
      ).resolves.toEqual({ status: "skip", message: "Skipped existing local file." });
      await expect(
        resolveDownloadTarget(root, "file.txt", "", "cancel", "directory"),
      ).resolves.toEqual({
        status: "cancel",
        message: "Canceled because the local file already exists.",
      });
      await expect(resolveDownloadTarget(root, "file.txt", "", "ask", "directory")).rejects.toThrow(
        "Local file already exists and no conflict policy was selected.",
      );
      await expect(
        resolveDownloadTarget(root, "file.txt", "", "overwrite", "directory"),
      ).resolves.toEqual({ status: "download", path: join(root, "file.txt") });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects overwrite when the target path is a directory", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-target-directory-"));
    try {
      await mkdir(join(root, "file.txt"));
      await expect(
        resolveDownloadTarget(root, "file.txt", "", "overwrite", "directory"),
      ).rejects.toThrow("Local destination already exists and is not a regular file.");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("chooses the first available local rename target", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-target-rename-"));
    try {
      await writeFile(join(root, "file.txt"), "local");
      await writeFile(join(root, "file (1).txt"), "existing");
      await writeFile(join(root, "README"), "local");
      await expect(
        resolveDownloadTarget(root, "file.txt", "", "rename", "directory"),
      ).resolves.toEqual({
        status: "download",
        path: join(root, "file (2).txt"),
      });
      await expect(
        resolveDownloadTarget(root, "README", "", "rename", "directory"),
      ).resolves.toEqual({
        status: "download",
        path: join(root, "README (1)"),
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails safely when local conflict rename cannot find a free path", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-target-rename-full-"));
    try {
      await writeFile(join(root, "file.txt"), "local");
      const occupied = Array.from({ length: 9_999 }, (_item, index) =>
        join(root, `file (${index + 1}).txt`),
      );
      for (let index = 0; index < occupied.length; index += 250) {
        await Promise.all(occupied.slice(index, index + 250).map((path) => writeFile(path, "")));
      }

      await expect(
        resolveDownloadTarget(root, "file.txt", "", "rename", "directory"),
      ).rejects.toThrow("Could not find a non-conflicting local file name.");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
