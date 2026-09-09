import { chmod, lstat, mkdir, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppPaths } from "../app/paths.js";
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

async function writeRegistry(partPaths: unknown[]): Promise<void> {
  await writeFile(paths.partialRegistryFile, JSON.stringify({ schemaVersion: 1, partPaths }));
}

async function readRegistry(): Promise<unknown> {
  return JSON.parse(await readFile(paths.partialRegistryFile, "utf8"));
}

function holdNextSave(registry: PartialFileRegistry, failure?: Error) {
  const storage = registry as unknown as {
    load(): Promise<unknown>;
    save(partPaths: Set<string>): Promise<void>;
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

async function expectCommittedPaths(partPaths: string[]): Promise<void> {
  expect(await readRegistry()).toEqual({ schemaVersion: 1, partPaths: [...partPaths].sort() });
  expect((await stat(paths.partialRegistryFile)).mode & 0o777).toBe(0o600);
  await expect(lstat(`${paths.partialRegistryFile}.tmp`)).rejects.toMatchObject({ code: "ENOENT" });
}

describe("PartialFileRegistry transactions", () => {
  it.each(["register", "unregister"] as const)(
    "preserves committed entries when register overlaps %s",
    async (operation) => {
      const existing = join(root, "existing.part");
      const added = join(root, "added.part");
      const other = join(root, "other.part");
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
    const stale = join(root, "stale.part");
    const added = join(root, "added.part");
    await writeFile(stale, "stale");
    await writeFile(added, "new download");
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
    await expect(stat(stale)).rejects.toMatchObject({ code: "ENOENT" });
    expect(await readFile(added, "utf8")).toBe("new download");
    await expectCommittedPaths([added]);
  });

  it("rejects a failed transaction without poisoning an already queued registration", async () => {
    const existing = join(root, "existing.part");
    const failed = join(root, "failed.part");
    const added = join(root, "added.part");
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
    const keep = join(root, "keep.part");
    const stale = join(root, "stale.part");
    await writeFile(keep, "keep");
    await writeFile(stale, "stale");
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
    expect(await readFile(keep, "utf8")).toBe("keep");
    await expect(stat(stale)).rejects.toMatchObject({ code: "ENOENT" });
    await expectCommittedPaths([]);
  });

  it("recovers after a filesystem write failure without committing the failed entry", async () => {
    const existing = join(root, "existing.part");
    const failed = join(root, "failed.part");
    const added = join(root, "added.part");
    await writeRegistry([existing]);
    const registry = new PartialFileRegistry(paths);
    const tmp = `${paths.partialRegistryFile}.tmp`;
    await mkdir(tmp);

    await expect(registry.register(failed)).rejects.toMatchObject({ code: "EISDIR" });
    expect(await readRegistry()).toEqual({ schemaVersion: 1, partPaths: [existing] });

    await rm(tmp, { recursive: true });
    await registry.register(added);

    await expectCommittedPaths([existing, added]);
  });
});

describe("PartialFileRegistry registration", () => {
  it("persists registered part paths and sweeps them on startup", async () => {
    const first = join(root, "one.part");
    const second = join(root, "two.part");
    await writeFile(first, "one");
    await writeFile(second, "two");
    const registry = new PartialFileRegistry(paths);

    await registry.register(first);
    await registry.register(second);
    await registry.unregister(second);

    expect(await readRegistry()).toEqual({ schemaVersion: 1, partPaths: [first] });

    expect(await registry.sweep()).toBe(1);

    await expect(stat(first)).rejects.toThrow("ENOENT");
    await expect(stat(second)).resolves.toBeDefined();
    expect(await readRegistry()).toEqual({ schemaVersion: 1, partPaths: [] });
  });

  it("does not persist invalid registered part paths", async () => {
    const valid = join(root, "valid.part");
    const notPart = join(root, "valid.tmp");
    const registry = new PartialFileRegistry(paths);

    await registry.register("relative.part");
    await registry.register(notPart);
    await registry.unregister("relative.part");

    await expect(readFile(paths.partialRegistryFile, "utf8")).rejects.toThrow("ENOENT");

    await registry.register(valid);

    expect(await readRegistry()).toEqual({ schemaVersion: 1, partPaths: [valid] });
  });

  it("repairs stale temporary registry permissions before replacing the registry", async () => {
    const part = join(root, "download.part");
    await writeFile(part, "partial");
    await writeFile(`${paths.partialRegistryFile}.tmp`, "stale");
    await chmod(`${paths.partialRegistryFile}.tmp`, 0o644);
    const registry = new PartialFileRegistry(paths);

    await registry.register(part);

    expect((await stat(paths.partialRegistryFile)).mode & 0o777).toBe(0o600);
    expect(await readRegistry()).toEqual({ schemaVersion: 1, partPaths: [part] });
  });
});

describe("PartialFileRegistry unsupported schemas", () => {
  it("ignores unsupported future registry schemas during startup sweep", async () => {
    const futurePart = join(root, "future.part");
    const futureRegistry = JSON.stringify({ schemaVersion: 2, partPaths: [futurePart] }, null, 2);
    await writeFile(futurePart, "future partial");
    await writeFile(paths.partialRegistryFile, futureRegistry);
    await chmod(paths.partialRegistryFile, 0o644);
    const registry = new PartialFileRegistry(paths);

    expect(await registry.sweep()).toBe(0);

    await expect(stat(futurePart)).resolves.toBeDefined();
    expect(await readFile(paths.partialRegistryFile, "utf8")).toBe(futureRegistry);
    expect((await stat(paths.partialRegistryFile)).mode & 0o777).toBe(0o600);
  });

  it("does not rewrite unsupported future registry schemas on register or unregister", async () => {
    const currentPart = join(root, "current.part");
    const futurePart = join(root, "future.part");
    const futureRegistry = JSON.stringify(
      { schemaVersion: 2, partPaths: [futurePart], owner: "future-version" },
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

    await writeFile(paths.partialRegistryFile, "{broken");
    expect(await registry.sweep()).toBe(0);

    await writeRegistry("not-a-list" as unknown as unknown[]);
    expect(await registry.sweep()).toBe(0);
  });

  it("repairs permissive existing registry file permissions after load", async () => {
    const blocked = join(root, "blocked.part");
    await mkdir(blocked);
    await writeRegistry([blocked]);
    await chmod(paths.partialRegistryFile, 0o644);
    const registry = new PartialFileRegistry(paths);

    expect(await registry.sweep()).toBe(0);

    expect((await stat(paths.partialRegistryFile)).mode & 0o777).toBe(0o600);
    expect(await readRegistry()).toEqual({ schemaVersion: 1, partPaths: [blocked] });
  });

  it("sweeps dangling symlink part paths without following them", async () => {
    const link = join(root, "linked.part");
    const target = join(root, "outside.txt");
    await symlink(target, link);
    await writeRegistry([link]);
    const registry = new PartialFileRegistry(paths);

    expect(await registry.sweep()).toBe(1);

    await expect(lstat(link)).rejects.toThrow("ENOENT");
    await expect(stat(target)).rejects.toThrow("ENOENT");
    expect(await readRegistry()).toEqual({ schemaVersion: 1, partPaths: [] });
  });

  it("sweeps only partial-file entries from mixed restored registries", async () => {
    const first = join(root, "first.part");
    const second = join(root, "second.part");
    const missing = join(root, "missing.part");
    const notPartial = join(root, "keep.txt");
    const partialDirectory = join(root, "directory.part");
    await writeFile(first, "first");
    await writeFile(second, "second");
    await writeFile(notPartial, "keep");
    await mkdir(partialDirectory);
    await writeRegistry([
      first,
      12,
      null,
      { path: "ignored" },
      second,
      missing,
      notPartial,
      partialDirectory,
      "relative.part",
    ]);
    const registry = new PartialFileRegistry(paths);

    expect(await registry.sweep()).toBe(2);

    await expect(stat(first)).rejects.toThrow("ENOENT");
    await expect(stat(second)).rejects.toThrow("ENOENT");
    await expect(stat(notPartial)).resolves.toBeDefined();
    await expect(stat(partialDirectory)).resolves.toBeDefined();
    expect(await readRegistry()).toEqual({ schemaVersion: 1, partPaths: [partialDirectory] });
  });
});
