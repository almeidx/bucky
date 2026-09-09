import {
  chmod,
  lstat,
  mkdir,
  open,
  readFile,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppPaths } from "../app/paths.js";
import type { OwnedPartialFile } from "./ownedPartialFile.js";
import { PartialFileRegistry } from "./partialRegistry.js";
import { tempPartialRegistryPaths } from "./partialRegistryTestHarness.js";

let root: string;
let paths: AppPaths;

beforeEach(async () => {
  ({ root, paths } = await tempPartialRegistryPaths());
});

afterEach(async () => {
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

async function createPart(name: string, contents = "partial"): Promise<OwnedPartialFile> {
  const path = join(root, name);
  const handle = await open(path, "wx", 0o600);
  try {
    await handle.writeFile(contents);
    const entry = await handle.stat({ bigint: true });
    return {
      path,
      dev: String(entry.dev),
      ino: String(entry.ino),
      birthtimeNs: String(entry.birthtimeNs),
    };
  } finally {
    await handle.close();
  }
}

async function writeRegistry(partFiles: unknown): Promise<void> {
  await writeFile(paths.partialRegistryFile, JSON.stringify({ schemaVersion: 2, partFiles }));
}

async function readRegistry(): Promise<unknown> {
  return JSON.parse(await readFile(paths.partialRegistryFile, "utf8"));
}

function holdNextSave(registry: PartialFileRegistry, failure?: Error) {
  const storage = registry as unknown as {
    load(): Promise<unknown>;
    save(partFiles: Map<string, OwnedPartialFile>): Promise<void>;
  };
  const save = storage.save.bind(storage);
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  vi.spyOn(storage, "save").mockImplementationOnce(async (partPaths) => {
    started.resolve();
    await release.promise;
    if (failure) {
      throw failure;
    }
    await save(partPaths);
  });
  return {
    started: started.promise,
    release: () => release.resolve(),
    load: vi.spyOn(storage, "load"),
  };
}

async function expectCommittedPaths(partFiles: OwnedPartialFile[]): Promise<void> {
  expect(await readRegistry()).toEqual({
    schemaVersion: 2,
    partFiles: [...partFiles].sort((a, b) => a.path.localeCompare(b.path)),
  });
  expect((await stat(paths.partialRegistryFile)).mode & 0o777).toBe(0o600);
  await expect(lstat(`${paths.partialRegistryFile}.tmp`)).rejects.toMatchObject({ code: "ENOENT" });
}

describe("PartialFileRegistry transactions", () => {
  it.each(["register", "unregister"] as const)(
    "preserves committed entries when register overlaps %s",
    async (operation) => {
      const existing = await createPart("existing.part");
      const added = await createPart("added.part");
      const other = await createPart("other.part");
      await writeRegistry(operation === "register" ? [existing] : [existing, other]);
      const registry = new PartialFileRegistry(paths);
      const barrier = holdNextSave(registry);

      const first = registry.register(added);
      await barrier.started;
      const second = registry[operation](other);
      const results = Promise.allSettled([first, second]);
      try {
        // The next transaction must not read a snapshot that predates this save.
        expect(barrier.load).toHaveBeenCalledTimes(1);
      } finally {
        barrier.release();
        await results;
      }

      expect(await results).toEqual([
        { status: "fulfilled", value: undefined },
        { status: "fulfilled", value: undefined },
      ]);
      await expectCommittedPaths(
        operation === "register" ? [existing, added, other] : [existing, added],
      );
    },
  );

  it("preserves registrations queued during a startup sweep", async () => {
    const stale = await createPart("stale.part", "stale");
    const added = await createPart("added.part");
    await writeRegistry([stale]);
    const registry = new PartialFileRegistry(paths);
    const barrier = holdNextSave(registry);

    const sweep = registry.sweep();
    await barrier.started;
    const registration = registry.register(added);
    const results = Promise.allSettled([sweep, registration]);
    try {
      expect(barrier.load).toHaveBeenCalledTimes(1);
    } finally {
      barrier.release();
      await results;
    }

    expect(await results).toEqual([
      { status: "fulfilled", value: 1 },
      { status: "fulfilled", value: undefined },
    ]);
    await expect(stat(stale.path)).rejects.toMatchObject({ code: "ENOENT" });
    expect(await readFile(added.path, "utf8")).toBe("partial");
    await expectCommittedPaths([added]);
  });

  it("rejects a failed transaction without poisoning an already queued registration", async () => {
    const existing = await createPart("existing.part");
    const failed = await createPart("failed.part");
    const added = await createPart("added.part");
    await writeRegistry([existing]);
    const registry = new PartialFileRegistry(paths);
    const failure = new Error("Registry write failed");
    const barrier = holdNextSave(registry, failure);

    const first = registry.register(failed);
    await barrier.started;
    const second = registry.register(added);
    const results = Promise.allSettled([first, second]);
    barrier.release();

    expect(await results).toEqual([
      { status: "rejected", reason: failure },
      { status: "fulfilled", value: undefined },
    ]);
    await expectCommittedPaths([existing, added]);
  });

  it("preserves an unregistered file when its transaction overlaps a sweep", async () => {
    const keep = await createPart("keep.part", "keep");
    const stale = await createPart("stale.part", "stale");
    await writeRegistry([keep, stale]);
    const registry = new PartialFileRegistry(paths);
    const barrier = holdNextSave(registry);

    const unregistration = registry.unregister(keep);
    await barrier.started;
    const sweep = registry.sweep();
    const results = Promise.allSettled([unregistration, sweep]);
    try {
      expect(barrier.load).toHaveBeenCalledTimes(1);
    } finally {
      barrier.release();
      await results;
    }

    expect(await results).toEqual([
      { status: "fulfilled", value: undefined },
      { status: "fulfilled", value: 1 },
    ]);
    expect(await readFile(keep.path, "utf8")).toBe("keep");
    await expect(stat(stale.path)).rejects.toMatchObject({ code: "ENOENT" });
    await expectCommittedPaths([]);
  });

  it("recovers after a filesystem write failure without committing the failed entry", async () => {
    const existing = await createPart("existing.part");
    const failed = await createPart("failed.part");
    const added = await createPart("added.part");
    await writeRegistry([existing]);
    const registry = new PartialFileRegistry(paths);
    const tmp = `${paths.partialRegistryFile}.tmp`;
    await mkdir(tmp);

    await expect(registry.register(failed)).rejects.toMatchObject({ code: "EISDIR" });
    expect(await readRegistry()).toEqual({ schemaVersion: 2, partFiles: [existing] });

    await rm(tmp, { recursive: true });
    await registry.register(added);

    await expectCommittedPaths([existing, added]);
  });
});

describe("PartialFileRegistry registration", () => {
  it("persists ownership and sweeps registered files after restarting", async () => {
    const first = await createPart("one.part", "one");
    const second = await createPart("two.part", "two");
    const registry = new PartialFileRegistry(paths);

    await registry.register(first);
    await registry.register(second);
    await registry.unregister(second);

    expect(await readRegistry()).toEqual({ schemaVersion: 2, partFiles: [first] });
    expect(await new PartialFileRegistry(paths).sweep()).toBe(1);

    await expect(stat(first.path)).rejects.toThrow("ENOENT");
    expect(await readFile(second.path, "utf8")).toBe("two");
    expect(await readRegistry()).toEqual({ schemaVersion: 2, partFiles: [] });
  });

  it("keeps a newer ownership record when stale cleanup unregisters the same path", async () => {
    const first = await createPart("reused.part", "first");
    const registry = new PartialFileRegistry(paths);
    await registry.register(first);
    await rename(first.path, join(root, "moved-original"));
    const second = await createPart("reused.part", "second");
    await registry.register(second);

    await registry.unregister(first);

    expect(await readRegistry()).toEqual({ schemaVersion: 2, partFiles: [second] });
    expect(await new PartialFileRegistry(paths).sweep()).toBe(1);
    expect(await readFile(join(root, "moved-original"), "utf8")).toBe("first");
  });

  it("does not persist entries without an absolute path and complete ownership identity", async () => {
    const valid = await createPart("valid.part");
    const registry = new PartialFileRegistry(paths);
    const invalidEntries = [
      "relative.part",
      { ...valid, path: "relative.part" },
      { path: valid.path },
      { ...valid, ino: undefined },
      { ...valid, dev: "invalid" },
      { ...valid, birthtimeNs: 0 },
    ];

    for (const entry of invalidEntries) {
      await registry.register(entry as OwnedPartialFile);
    }
    await registry.unregister({ ...valid, path: "relative.part" });

    await expect(readFile(paths.partialRegistryFile, "utf8")).rejects.toThrow("ENOENT");

    await registry.register(valid);

    expect(await readRegistry()).toEqual({ schemaVersion: 2, partFiles: [valid] });
  });

  it("repairs stale temporary registry permissions before replacing the registry", async () => {
    const part = await createPart("download.part");
    await writeFile(`${paths.partialRegistryFile}.tmp`, "stale");
    await chmod(`${paths.partialRegistryFile}.tmp`, 0o644);
    const registry = new PartialFileRegistry(paths);

    await registry.register(part);

    expect((await stat(paths.partialRegistryFile)).mode & 0o777).toBe(0o600);
    expect(await readRegistry()).toEqual({ schemaVersion: 2, partFiles: [part] });
  });
});

describe("PartialFileRegistry unsupported schemas", () => {
  it("ignores unsupported future registry schemas during startup sweep", async () => {
    const futurePart = await createPart("future.part", "future partial");
    const futureRegistry = JSON.stringify({ schemaVersion: 3, partFiles: [futurePart] }, null, 2);
    await writeFile(paths.partialRegistryFile, futureRegistry);
    await chmod(paths.partialRegistryFile, 0o644);
    const registry = new PartialFileRegistry(paths);

    expect(await registry.sweep()).toBe(0);

    expect(await readFile(futurePart.path, "utf8")).toBe("future partial");
    expect(await readFile(paths.partialRegistryFile, "utf8")).toBe(futureRegistry);
    expect((await stat(paths.partialRegistryFile)).mode & 0o777).toBe(0o600);
  });

  it("does not rewrite unsupported future registry schemas on register or unregister", async () => {
    const currentPart = await createPart("current.part");
    const futurePart = await createPart("future.part");
    const futureRegistry = JSON.stringify(
      { schemaVersion: 3, partFiles: [futurePart], owner: "future-version" },
      null,
      2,
    );
    await writeFile(paths.partialRegistryFile, futureRegistry);
    const registry = new PartialFileRegistry(paths);

    await registry.register(currentPart);
    await registry.unregister(futurePart);

    expect(await readFile(paths.partialRegistryFile, "utf8")).toBe(futureRegistry);
  });
});

describe("PartialFileRegistry restored sweeps", () => {
  it("tolerates missing or malformed registries", async () => {
    const registry = new PartialFileRegistry(paths);

    expect(await registry.sweep()).toBe(0);

    for (const contents of ["{broken", "null", "[]", "12"]) {
      await writeFile(paths.partialRegistryFile, contents);
      expect(await registry.sweep()).toBe(0);
    }

    await writeRegistry("not-a-list");
    expect(await registry.sweep()).toBe(0);
  });

  it.each([undefined, 0, 1])(
    "preserves legacy files while migrating schema %s",
    async (schemaVersion) => {
      const legacyPart = await createPart("legacy.part", "unverified legacy download");
      const target = join(root, "outside.txt");
      const link = join(root, "linked.part");
      await writeFile(target, "keep target");
      await symlink(target, link);
      await writeFile(
        paths.partialRegistryFile,
        JSON.stringify({ schemaVersion, partPaths: [legacyPart.path, link] }),
      );
      const registry = new PartialFileRegistry(paths);

      expect(await registry.sweep()).toBe(0);

      expect(await readFile(legacyPart.path, "utf8")).toBe("unverified legacy download");
      expect((await lstat(link)).isSymbolicLink()).toBe(true);
      expect(await readFile(target, "utf8")).toBe("keep target");
      expect(await readRegistry()).toEqual({ schemaVersion: 2, partFiles: [] });
    },
  );

  it("preserves legacy files when registering a newly owned file", async () => {
    const legacyPart = await createPart("legacy.part", "legacy");
    const owned = await createPart("owned.part", "owned");
    await writeFile(
      paths.partialRegistryFile,
      JSON.stringify({ schemaVersion: 1, partPaths: [legacyPart.path] }),
    );

    await new PartialFileRegistry(paths).register(owned);

    expect(await readRegistry()).toEqual({ schemaVersion: 2, partFiles: [owned] });
    expect(await new PartialFileRegistry(paths).sweep()).toBe(1);
    expect(await readFile(legacyPart.path, "utf8")).toBe("legacy");
  });

  it("repairs permissive existing registry file permissions after load", async () => {
    await writeRegistry([]);
    await chmod(paths.partialRegistryFile, 0o644);

    expect(await new PartialFileRegistry(paths).sweep()).toBe(0);

    expect((await stat(paths.partialRegistryFile)).mode & 0o777).toBe(0o600);
    expect(await readRegistry()).toEqual({ schemaVersion: 2, partFiles: [] });
  });

  it("preserves a different regular file that replaced a registered file", async () => {
    const part = await createPart("registered.part", "original");
    await new PartialFileRegistry(paths).register(part);
    const originalPath = join(root, "moved-original.part");
    await rename(part.path, originalPath);
    await writeFile(part.path, "unrelated replacement");

    expect(await new PartialFileRegistry(paths).sweep()).toBe(0);

    expect(await readFile(part.path, "utf8")).toBe("unrelated replacement");
    expect(await readFile(originalPath, "utf8")).toBe("original");
    expect(await readRegistry()).toEqual({ schemaVersion: 2, partFiles: [] });
  });

  it.each([false, true])(
    "preserves a replacement symlink with target missing=%s",
    async (missingTarget) => {
      const part = await createPart("registered.part");
      await new PartialFileRegistry(paths).register(part);
      const target = join(root, "outside.txt");
      if (!missingTarget) {
        await writeFile(target, "keep target");
      }
      await rm(part.path);
      await symlink(target, part.path);

      expect(await new PartialFileRegistry(paths).sweep()).toBe(0);

      expect((await lstat(part.path)).isSymbolicLink()).toBe(true);
      expect(await readFile(target, "utf8").catch(() => undefined)).toBe(
        missingTarget ? undefined : "keep target",
      );
      expect(await readRegistry()).toEqual({ schemaVersion: 2, partFiles: [] });
    },
  );

  it("sweeps only verified regular files from mixed restored registries", async () => {
    const owned = await createPart("owned.part");
    const missing = await createPart("missing.part");
    const replaced = await createPart("directory.part");
    const unverified = await createPart("unverified.part", "keep");
    await rm(missing.path);
    await rm(replaced.path);
    await mkdir(replaced.path);
    await writeRegistry([
      owned,
      12,
      null,
      { path: "ignored" },
      missing,
      replaced,
      unverified.path,
      { path: unverified.path },
      { ...unverified, path: "relative.part" },
    ]);

    expect(await new PartialFileRegistry(paths).sweep()).toBe(1);

    await expect(stat(owned.path)).rejects.toThrow("ENOENT");
    expect(await readFile(unverified.path, "utf8")).toBe("keep");
    expect((await stat(replaced.path)).isDirectory()).toBe(true);
    expect(await readRegistry()).toEqual({ schemaVersion: 2, partFiles: [] });
  });
});
