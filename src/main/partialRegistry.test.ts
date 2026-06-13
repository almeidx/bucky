import {
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PartialFileRegistry } from "./partialRegistry.js";
import type { AppPaths } from "./paths.js";

describe("PartialFileRegistry", () => {
  it("persists registered part paths and sweeps them on startup", async () => {
    const { root, paths } = await tempPaths();
    try {
      const first = join(root, "one.part");
      const second = join(root, "two.part");
      await writeFile(first, "one");
      await writeFile(second, "two");
      const registry = new PartialFileRegistry(paths);

      await registry.register(first);
      await registry.register(second);
      await registry.unregister(second);

      expect(JSON.parse(await readFile(paths.partialRegistryFile, "utf8"))).toEqual({
        schemaVersion: 1,
        partPaths: [first],
      });

      expect(await registry.sweep()).toBe(1);

      await expect(stat(first)).rejects.toThrow("ENOENT");
      await expect(stat(second)).resolves.toBeDefined();
      expect(JSON.parse(await readFile(paths.partialRegistryFile, "utf8"))).toEqual({
        schemaVersion: 1,
        partPaths: [],
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("does not persist invalid registered part paths", async () => {
    const { root, paths } = await tempPaths();
    try {
      const valid = join(root, "valid.part");
      const notPart = join(root, "valid.tmp");
      const registry = new PartialFileRegistry(paths);

      await registry.register("relative.part");
      await registry.register(notPart);
      await registry.unregister("relative.part");

      await expect(readFile(paths.partialRegistryFile, "utf8")).rejects.toThrow("ENOENT");

      await registry.register(valid);

      expect(JSON.parse(await readFile(paths.partialRegistryFile, "utf8"))).toEqual({
        schemaVersion: 1,
        partPaths: [valid],
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("tolerates missing or malformed registries", async () => {
    const { root, paths } = await tempPaths();
    try {
      const registry = new PartialFileRegistry(paths);

      expect(await registry.sweep()).toBe(0);

      await writeFile(paths.partialRegistryFile, "{broken");
      expect(await registry.sweep()).toBe(0);

      await writeFile(
        paths.partialRegistryFile,
        JSON.stringify({ schemaVersion: 1, partPaths: "not-a-list" }),
      );
      expect(await registry.sweep()).toBe(0);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("ignores unsupported future registry schemas during startup sweep", async () => {
    const { root, paths } = await tempPaths();
    try {
      const futurePart = join(root, "future.part");
      const futureRegistry = JSON.stringify(
        {
          schemaVersion: 2,
          partPaths: [futurePart],
        },
        null,
        2,
      );
      await writeFile(futurePart, "future partial");
      await writeFile(paths.partialRegistryFile, futureRegistry);
      await chmod(paths.partialRegistryFile, 0o644);
      const registry = new PartialFileRegistry(paths);

      expect(await registry.sweep()).toBe(0);

      await expect(stat(futurePart)).resolves.toBeDefined();
      expect(await readFile(paths.partialRegistryFile, "utf8")).toBe(futureRegistry);
      expect((await stat(paths.partialRegistryFile)).mode & 0o777).toBe(0o600);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("does not rewrite unsupported future registry schemas on register or unregister", async () => {
    const { root, paths } = await tempPaths();
    try {
      const currentPart = join(root, "current.part");
      const futurePart = join(root, "future.part");
      const futureRegistry = JSON.stringify(
        {
          schemaVersion: 2,
          partPaths: [futurePart],
          owner: "future-version",
        },
        null,
        2,
      );
      await writeFile(paths.partialRegistryFile, futureRegistry);
      const registry = new PartialFileRegistry(paths);

      await registry.register(currentPart);
      await registry.unregister(futurePart);

      expect(await readFile(paths.partialRegistryFile, "utf8")).toBe(futureRegistry);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("clears missing restored part paths without counting removals", async () => {
    const { root, paths } = await tempPaths();
    try {
      const missing = join(root, "missing.part");
      await writeFile(
        paths.partialRegistryFile,
        JSON.stringify({ schemaVersion: 1, partPaths: [missing] }),
      );
      const registry = new PartialFileRegistry(paths);

      expect(await registry.sweep()).toBe(0);

      expect(JSON.parse(await readFile(paths.partialRegistryFile, "utf8"))).toEqual({
        schemaVersion: 1,
        partPaths: [],
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("keeps unremoved part paths registered for a later startup retry", async () => {
    const { root, paths } = await tempPaths();
    try {
      const removable = join(root, "removable.part");
      const blocked = join(root, "blocked.part");
      await writeFile(removable, "remove me");
      await mkdir(blocked);
      await writeFile(
        paths.partialRegistryFile,
        JSON.stringify({ schemaVersion: 1, partPaths: [removable, blocked] }),
      );
      const registry = new PartialFileRegistry(paths);

      expect(await registry.sweep()).toBe(1);

      await expect(stat(removable)).rejects.toThrow("ENOENT");
      await expect(stat(blocked)).resolves.toBeDefined();
      expect(JSON.parse(await readFile(paths.partialRegistryFile, "utf8"))).toEqual({
        schemaVersion: 1,
        partPaths: [blocked],
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("repairs permissive existing registry file permissions after load", async () => {
    const { root, paths } = await tempPaths();
    try {
      const blocked = join(root, "blocked.part");
      await mkdir(blocked);
      await writeFile(
        paths.partialRegistryFile,
        JSON.stringify({ schemaVersion: 1, partPaths: [blocked] }),
      );
      await chmod(paths.partialRegistryFile, 0o644);
      const registry = new PartialFileRegistry(paths);

      expect(await registry.sweep()).toBe(0);

      expect((await stat(paths.partialRegistryFile)).mode & 0o777).toBe(0o600);
      expect(JSON.parse(await readFile(paths.partialRegistryFile, "utf8"))).toEqual({
        schemaVersion: 1,
        partPaths: [blocked],
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("repairs stale temporary registry permissions before replacing the registry", async () => {
    const { root, paths } = await tempPaths();
    try {
      const part = join(root, "download.part");
      await writeFile(part, "partial");
      await writeFile(`${paths.partialRegistryFile}.tmp`, "stale");
      await chmod(`${paths.partialRegistryFile}.tmp`, 0o644);
      const registry = new PartialFileRegistry(paths);

      await registry.register(part);

      expect((await stat(paths.partialRegistryFile)).mode & 0o777).toBe(0o600);
      expect(JSON.parse(await readFile(paths.partialRegistryFile, "utf8"))).toEqual({
        schemaVersion: 1,
        partPaths: [part],
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("sweeps dangling symlink part paths without following them", async () => {
    const { root, paths } = await tempPaths();
    try {
      const link = join(root, "linked.part");
      const target = join(root, "outside.txt");
      await symlink(target, link);
      await writeFile(
        paths.partialRegistryFile,
        JSON.stringify({ schemaVersion: 1, partPaths: [link] }),
      );
      const registry = new PartialFileRegistry(paths);

      expect(await registry.sweep()).toBe(1);

      await expect(lstat(link)).rejects.toThrow("ENOENT");
      await expect(stat(target)).rejects.toThrow("ENOENT");
      expect(JSON.parse(await readFile(paths.partialRegistryFile, "utf8"))).toEqual({
        schemaVersion: 1,
        partPaths: [],
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("sweeps only partial-file entries from mixed restored registries", async () => {
    const { root, paths } = await tempPaths();
    try {
      const first = join(root, "first.part");
      const second = join(root, "second.part");
      const notPartial = join(root, "keep.txt");
      const partialDirectory = join(root, "directory.part");
      const relativePart = "relative.part";
      await writeFile(first, "first");
      await writeFile(second, "second");
      await writeFile(notPartial, "keep");
      await mkdir(partialDirectory);
      await writeFile(
        paths.partialRegistryFile,
        JSON.stringify({
          schemaVersion: 1,
          partPaths: [
            first,
            12,
            null,
            { path: "ignored" },
            second,
            notPartial,
            partialDirectory,
            relativePart,
          ],
        }),
      );
      const registry = new PartialFileRegistry(paths);

      expect(await registry.sweep()).toBe(2);

      await expect(stat(first)).rejects.toThrow("ENOENT");
      await expect(stat(second)).rejects.toThrow("ENOENT");
      await expect(stat(notPartial)).resolves.toBeDefined();
      await expect(stat(partialDirectory)).resolves.toBeDefined();
      expect(JSON.parse(await readFile(paths.partialRegistryFile, "utf8"))).toEqual({
        schemaVersion: 1,
        partPaths: [partialDirectory],
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

async function tempPaths(): Promise<{ root: string; paths: AppPaths }> {
  const root = await mkdtemp(join(tmpdir(), "bucky-partials-"));
  return {
    root,
    paths: {
      configDir: root,
      stateDir: root,
      logDir: root,
      tempDir: root,
      configFile: join(root, "config.toml"),
      stateFile: join(root, "state.json"),
      partialRegistryFile: join(root, "partials.json"),
    },
  };
}
