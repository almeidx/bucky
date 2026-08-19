import { chmod, lstat, mkdir, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AppPaths } from "../app/paths.js";
import { PartialFileRegistry } from "./partialRegistry.js";
import { tempPartialRegistryPaths } from "./partialRegistryTestHarness.js";

let root: string;
let paths: AppPaths;

beforeEach(async () => {
  ({ root, paths } = await tempPartialRegistryPaths());
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

async function writeRegistry(partPaths: unknown[]): Promise<void> {
  await writeFile(paths.partialRegistryFile, JSON.stringify({ schemaVersion: 1, partPaths }));
}

async function readRegistry(): Promise<unknown> {
  return JSON.parse(await readFile(paths.partialRegistryFile, "utf8"));
}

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
