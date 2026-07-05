import { chmod, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PartialFileRegistry } from "./partialRegistry.js";
import { tempPartialRegistryPaths } from "./partialRegistryTestHarness.js";

describe("PartialFileRegistry recovery", () => {
  it("ignores unsupported future registry schemas during startup sweep", async () => {
    const { root, paths } = await tempPartialRegistryPaths();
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
    const { root, paths } = await tempPartialRegistryPaths();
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

  it("repairs permissive existing registry file permissions after load", async () => {
    const { root, paths } = await tempPartialRegistryPaths();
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
    const { root, paths } = await tempPartialRegistryPaths();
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
});
