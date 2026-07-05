import { rm } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { ConfigStore } from "./configStore.js";
import { makePaths } from "./configStoreTestHarness.js";

describe("ConfigStore preferences", () => {
  it("normalizes preference setter inputs before persisting config", async () => {
    const { root, paths } = await makePaths();
    try {
      const store = new ConfigStore(paths);
      await store.load();

      await store.setDefaultDownloadDirectory(123, "yes");
      expect(store.snapshot.defaultDownloadDirectory).toBeUndefined();
      expect(store.snapshot.alwaysAskDownloadDirectory).toBe(false);

      await store.setDefaultDownloadDirectory("", 0);
      expect(store.snapshot.defaultDownloadDirectory).toBeUndefined();
      expect(store.snapshot.alwaysAskDownloadDirectory).toBe(false);

      await store.setDefaultDownloadDirectory("/tmp/downloads", 1);
      expect(store.snapshot.defaultDownloadDirectory).toBe("/tmp/downloads");
      expect(store.snapshot.alwaysAskDownloadDirectory).toBe(false);

      await store.setDefaultDownloadDirectory("/tmp/downloads", true);
      expect(store.snapshot.defaultDownloadDirectory).toBe("/tmp/downloads");
      expect(store.snapshot.alwaysAskDownloadDirectory).toBe(true);

      await store.setRowSoftCeiling("9000");
      expect(store.snapshot.rowSoftCeiling).toBe(9000);

      await store.setRowSoftCeiling(true);
      expect(store.snapshot.rowSoftCeiling).toBe(9000);

      await store.setRowSoftCeiling(["12000"]);
      expect(store.snapshot.rowSoftCeiling).toBe(9000);

      await store.setRowSoftCeiling({ value: 12000 });
      expect(store.snapshot.rowSoftCeiling).toBe(9000);

      await expect(store.setVerboseLogging("enabled")).resolves.toBe(false);
      expect(store.snapshot.verboseLogging).toBe(false);

      await expect(store.setVerboseLogging(true)).resolves.toBe(true);
      expect(store.snapshot.verboseLogging).toBe(true);

      await expect(store.setVerboseLogging("")).resolves.toBe(false);
      expect(store.snapshot.verboseLogging).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
