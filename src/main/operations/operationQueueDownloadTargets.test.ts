import { mkdir, mkdtemp, realpath, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reserveDownloadTarget, resolveDownloadTarget } from "./operationQueueDownloadTargets.js";

describe("operationQueueDownloadTargets", () => {
  it("projects object keys into local paths while stripping the requested prefix", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-target-strip-")));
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
    const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-target-preferred-")));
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
    const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-target-conflict-")));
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
    const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-target-directory-")));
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
    const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-target-rename-")));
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
    const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-target-rename-full-")));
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

describe("download target reservations", () => {
  let root: string;
  let controller: AbortController;
  let releases: Array<() => void>;

  beforeEach(async () => {
    root = await realpath(await mkdtemp(join(tmpdir(), "bucky-target-reservation-")));
    controller = new AbortController();
    releases = [];
  });

  afterEach(async () => {
    controller.abort();
    for (const release of releases) release();
    await rm(root, { recursive: true, force: true });
  });

  async function reserve(
    policy: Parameters<typeof reserveDownloadTarget>[0]["policy"],
    overrides: Partial<Parameters<typeof reserveDownloadTarget>[0]> = {},
  ) {
    const result = await reserveDownloadTarget({
      destinationRoot: root,
      key: "file.txt",
      stripPrefix: "",
      destinationKind: "directory",
      policy,
      signal: controller.signal,
      ...overrides,
    });
    if (result.status === "download") releases.push(result.release);
    return result;
  }

  it("gives concurrent rename transfers distinct destinations before their files exist", async () => {
    const targets = await Promise.all([reserve("rename"), reserve("rename"), reserve("rename")]);
    expect(
      targets.map((target) => (target.status === "download" ? target.path : target.status)),
    ).toEqual([join(root, "file.txt"), join(root, "file (1).txt"), join(root, "file (2).txt")]);
  });

  it("applies skip, cancel, and ask to a reserved destination", async () => {
    await reserve("overwrite");
    await expect(reserve("skip")).resolves.toEqual({
      status: "skip",
      message: "Skipped existing local file.",
    });
    await expect(reserve("cancel")).resolves.toEqual({
      status: "cancel",
      message: "Canceled because the local file already exists.",
    });
    await expect(reserve("ask")).rejects.toThrow(
      "Local file already exists and no conflict policy was selected.",
    );
  });

  it("keeps overwrite waiting without blocking unrelated destinations", async () => {
    const first = await reserve("overwrite");
    if (first.status !== "download") throw new Error("Expected a download target.");
    const ready = vi.fn<() => void>();
    const second = reserve("overwrite").then((target) => {
      ready();
      return target;
    });
    await reserve("overwrite", { key: "unrelated.txt" });
    expect(ready).not.toHaveBeenCalled();

    await writeFile(first.path, "first transfer");
    first.release();
    await expect(second).resolves.toMatchObject({ status: "download", path: first.path });
    expect(ready).toHaveBeenCalledOnce();
  });

  it("rechecks the destination after its previous owner releases it", async () => {
    const first = await reserve("overwrite");
    if (first.status !== "download") throw new Error("Expected a download target.");
    const pending = reserve("overwrite");
    await reserve("overwrite", { key: "unrelated.txt" });
    await mkdir(first.path);
    first.release();
    await expect(pending).rejects.toThrow(
      "Local destination already exists and is not a regular file.",
    );
  });

  it("cancels an overwrite waiter without releasing another transfer's destination", async () => {
    const first = await reserve("overwrite");
    if (first.status !== "download") throw new Error("Expected a download target.");
    const canceled = new AbortController();
    const pending = reserve("overwrite", { signal: canceled.signal });
    const nextReady = vi.fn<() => void>();
    const next = reserve("overwrite").then((target) => {
      nextReady();
      return target;
    });
    await reserve("overwrite", { key: "unrelated.txt" });
    canceled.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(nextReady).not.toHaveBeenCalled();
    await expect(reserve("skip")).resolves.toMatchObject({ status: "skip" });
    first.release();
    await expect(next).resolves.toMatchObject({ status: "download", path: first.path });
  });

  it("allows another attempt after release and makes repeated release harmless", async () => {
    const first = await reserve("rename");
    if (first.status !== "download") throw new Error("Expected a download target.");
    first.release();
    const second = await reserve("rename");
    expect(second).toMatchObject({ status: "download", path: first.path });
    first.release();
    await expect(reserve("skip")).resolves.toMatchObject({ status: "skip" });
  });

  it("preserves a free preferred destination and skips reserved retry candidates", async () => {
    const preferredPath = join(root, "file (1).txt");
    await expect(reserve("rename", { preferredPath })).resolves.toMatchObject({
      status: "download",
      path: preferredPath,
    });
    await reserve("rename");
    await expect(reserve("rename", { preferredPath })).resolves.toMatchObject({
      status: "download",
      path: join(root, "file (2).txt"),
    });
  });

  it("coordinates directory and explicit file requests for the same destination", async () => {
    await reserve("rename");
    await expect(
      reserve("rename", {
        destinationKind: "file",
        destinationRoot: join(root, "file.txt"),
        key: "different-object.txt",
      }),
    ).resolves.toMatchObject({ status: "download", path: join(root, "file (1).txt") });
  });

  it.each(["", "new/nested"])(
    "coordinates explicit file aliases without creating missing parents (%s)",
    async (prefix) => {
      const alias = join(root, "alias");
      await symlink(root, alias, "dir");
      const key = prefix ? `${prefix}/file.txt` : "file.txt";
      await reserve("rename", { key });
      await expect(
        reserve("rename", {
          destinationKind: "file",
          destinationRoot: join(alias, key),
        }),
      ).resolves.toMatchObject({
        status: "download",
        path: join(alias, prefix, "file (1).txt"),
      });
      expect(await readdir(root)).toEqual(["alias"]);
    },
  );

  it("does not reserve a destination for an already canceled transfer", async () => {
    const canceled = new AbortController();
    canceled.abort();
    await expect(reserve("rename", { signal: canceled.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    await expect(reserve("skip")).resolves.toMatchObject({
      status: "download",
      path: join(root, "file.txt"),
    });
  });
});
