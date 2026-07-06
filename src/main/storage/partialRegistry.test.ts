import { readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PartialFileRegistry } from "./partialRegistry.js";
import { tempPartialRegistryPaths } from "./partialRegistryTestHarness.js";

describe("PartialFileRegistry", () => {
  it("persists registered part paths and sweeps them on startup", async () => {
    const { root, paths } = await tempPartialRegistryPaths();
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
    const { root, paths } = await tempPartialRegistryPaths();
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
});
