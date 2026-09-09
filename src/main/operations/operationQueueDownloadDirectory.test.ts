import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DownloadDirectory, DownloadDirectoryGuard } from "./operationQueueDownloadDirectory.js";
import { resolveDownloadTarget } from "./operationQueueDownloadTargets.js";

let root: string;

beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), "bucky-download-directory-")));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

async function outsideFixture(): Promise<{ outside: string; sentinel: string }> {
  const outside = join(root, "outside");
  const sentinel = join(outside, "keep.txt");
  await mkdir(outside);
  await chmod(outside, 0o755);
  await writeFile(sentinel, "Keep this outside file.");
  await chmod(sentinel, 0o640);
  return { outside, sentinel };
}

async function expectOutsideUnchanged(outside: string, sentinel: string): Promise<void> {
  expect(await readdir(outside)).toEqual(["keep.txt"]);
  expect(await readFile(sentinel, "utf8")).toBe("Keep this outside file.");
  expect((await stat(outside)).mode & 0o777).toBe(0o755);
  expect((await stat(sentinel)).mode & 0o777).toBe(0o640);
}

describe("DownloadDirectoryGuard", () => {
  it.each([false, true])(
    "rejects an outside descendant symlink before creating missing directories (dangling: %s)",
    async (dangling) => {
      const selected = join(root, "selected");
      await mkdir(selected);
      const { outside, sentinel } = await outsideFixture();
      await symlink(dangling ? join(outside, "missing") : outside, join(selected, "linked"), "dir");
      const guard = new DownloadDirectoryGuard(new DownloadDirectory(selected));

      await expect(
        guard.validate(join(selected, "linked", "new", "file.txt"), true),
      ).rejects.toThrow("Download destination directory is unsafe or has changed.");

      expect(await readdir(selected)).toEqual(["linked"]);
      await expectOutsideUnchanged(outside, sentinel);
    },
  );

  it("creates normal missing descendant directories for an accepted target", async () => {
    const selected = join(root, "selected");
    await mkdir(selected);
    const guard = new DownloadDirectoryGuard(new DownloadDirectory(selected));
    const destination = join(selected, "new", "nested", "file.txt");

    await guard.validate(destination, true);
    await writeFile(destination, "Downloaded content.");

    expect(await readFile(destination, "utf8")).toBe("Downloaded content.");
    await expect(guard.revalidate()).resolves.toBeUndefined();
  });

  it("rejects a preferred retry destination outside the selected root", async () => {
    const selected = join(root, "selected");
    await mkdir(selected);
    const { outside, sentinel } = await outsideFixture();

    await expect(
      resolveDownloadTarget(
        selected,
        "file.txt",
        "",
        "rename",
        "directory",
        join(outside, "new", "file (1).txt"),
      ),
    ).rejects.toThrow("Download destination must stay inside the selected directory.");

    expect(await readdir(selected)).toEqual([]);
    await expectOutsideUnchanged(outside, sentinel);
  });

  it("keeps the originally selected directory when its root symlink is retargeted", async () => {
    const selected = join(root, "selected");
    const accepted = join(root, "accepted");
    await mkdir(accepted);
    const { outside, sentinel } = await outsideFixture();
    await symlink(accepted, selected, "dir");
    const directory = new DownloadDirectory(selected);
    const guard = new DownloadDirectoryGuard(directory);
    await resolveDownloadTarget(
      selected,
      "file.txt",
      "",
      "overwrite",
      "directory",
      undefined,
      guard,
    );
    await rm(selected);
    await symlink(outside, selected, "dir");

    const target = await resolveDownloadTarget(
      selected,
      "nested/file.txt",
      "",
      "overwrite",
      "directory",
      undefined,
      new DownloadDirectoryGuard(directory),
    );

    expect(target).toEqual({ status: "download", path: join(accepted, "nested", "file.txt") });
    if (target.status !== "download") {
      throw new Error("Expected an accepted download destination.");
    }
    await guard.validate(target.path, true);
    await writeFile(target.path, "Downloaded content.");
    expect(await readFile(join(accepted, "nested", "file.txt"), "utf8")).toBe(
      "Downloaded content.",
    );
    await expectOutsideUnchanged(outside, sentinel);
  });

  it("accepts a selected root symlink located beneath its canonical target", async () => {
    const accepted = join(root, "accepted");
    const selected = join(accepted, "selected");
    await mkdir(accepted);
    await symlink(accepted, selected, "dir");

    await expect(
      resolveDownloadTarget(selected, "file.txt", "", "overwrite", "directory"),
    ).resolves.toEqual({ status: "download", path: join(accepted, "file.txt") });
  });

  it("preserves a canonical retry path that overlaps the former selected root alias", async () => {
    const accepted = join(root, "accepted");
    const selected = join(accepted, "selected");
    await mkdir(accepted);
    await symlink(accepted, selected, "dir");
    const directory = new DownloadDirectory(selected);
    await directory.resolveRoot();
    await rm(selected);
    await mkdir(selected);
    const preferred = join(selected, "file (1).txt");

    await expect(
      resolveDownloadTarget(
        selected,
        "selected/file.txt",
        "",
        "rename",
        "directory",
        preferred,
        new DownloadDirectoryGuard(directory),
      ),
    ).resolves.toEqual({ status: "download", path: preferred });
  });

  it("does not recreate an accepted parent that disappeared before staging", async () => {
    const selected = join(root, "selected");
    const parent = join(selected, "nested");
    await mkdir(parent, { recursive: true });
    const guard = new DownloadDirectoryGuard(new DownloadDirectory(selected));
    const destination = join(parent, "file.txt");
    await guard.validate(destination);
    await rm(parent, { recursive: true });

    await expect(guard.validate(destination, true)).rejects.toThrow(
      "Download destination directory is unsafe or has changed.",
    );
    expect(await readdir(selected)).toEqual([]);
  });

  it.each(["directory", "symlink"] as const)(
    "rejects replacement of an accepted descendant with another %s",
    async (replacement) => {
      const selected = join(root, "selected");
      const parent = join(selected, "nested");
      await mkdir(parent, { recursive: true });
      const { outside, sentinel } = await outsideFixture();
      const destination = join(parent, "new", "file.txt");
      const guard = new DownloadDirectoryGuard(new DownloadDirectory(selected));
      await guard.validate(destination);
      await rename(parent, join(selected, "original"));
      if (replacement === "directory") {
        await mkdir(parent);
      } else {
        await symlink(outside, parent, "dir");
      }

      await expect(guard.validate(destination, true)).rejects.toThrow(
        "Download destination directory is unsafe or has changed.",
      );
      await expect(guard.revalidate()).rejects.toThrow(
        "Download destination directory is unsafe or has changed.",
      );

      expect(await readdir(join(selected, "original"))).toEqual([]);
      expect(await readdir(parent)).toEqual(replacement === "directory" ? [] : ["keep.txt"]);
      await expectOutsideUnchanged(outside, sentinel);
    },
  );

  it.each(["directory", "symlink"] as const)(
    "rejects replacement of the canonical root with another %s",
    async (replacement) => {
      const selected = join(root, "selected");
      await mkdir(selected);
      const { outside, sentinel } = await outsideFixture();
      const destination = join(selected, "new", "file.txt");
      const guard = new DownloadDirectoryGuard(new DownloadDirectory(selected));
      await guard.validate(destination);
      await rename(selected, join(root, "original"));
      if (replacement === "directory") {
        await mkdir(selected);
      } else {
        await symlink(outside, selected, "dir");
      }

      await expect(guard.validate(destination, true)).rejects.toThrow(
        "Download destination directory is unsafe or has changed.",
      );

      expect(await readdir(join(root, "original"))).toEqual([]);
      expect(await readdir(selected)).toEqual(replacement === "directory" ? [] : ["keep.txt"]);
      await expectOutsideUnchanged(outside, sentinel);
    },
  );
});
