import { chmod, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import { StateStore } from "./stateStore.js";
import { tempPaths } from "./stateStoreTestHarness.js";

describe("StateStore", () => {
  it("creates default state and persists tab updates as unloaded shells", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      const initial = await store.load();
      expect(initial.tabs).toHaveLength(1);

      const tab = {
        ...initial.tabs[0]!,
        bucket: "bucket",
        prefix: "logs/",
        loaded: true,
      };
      await store.updateTab(tab);

      const reloaded = new StateStore(paths);
      const state = await reloaded.load();
      expect(state.tabs[0]?.bucket).toBe("bucket");
      expect(state.tabs[0]?.prefix).toBe("logs/");
      expect(state.tabs[0]?.loaded).toBe(false);
      expect((await stat(paths.stateFile)).mode & 0o777).toBe(0o600);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("serializes overlapping state updates", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      const initial = await store.load();
      const tab = initial.tabs[0]!;

      await Promise.all(
        Array.from({ length: 32 }, (_, index) =>
          store.updateTab({ ...tab, bucket: "bucket", prefix: `folder-${index}/` }),
        ),
      );

      const persisted = JSON.parse(await readFile(paths.stateFile, "utf8")) as {
        tabs: Array<{ prefix?: string }>;
      };
      expect(persisted.tabs[0]?.prefix).toBe("folder-31/");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rolls back an in-memory tab update when persistence fails", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      const initial = await store.load();
      await mkdir(`${paths.stateFile}.tmp`);

      await expect(
        store.updateTab({ ...initial.tabs[0]!, bucket: "archive", prefix: "logs/" }),
      ).rejects.toMatchObject({ code: "EISDIR" });

      expect(store.snapshot).toEqual(initial);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("preserves the latest overlapping tab update when an older write fails", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      const initial = await store.load();
      const firstWriteStarted = Promise.withResolvers<void>();
      const failFirstWrite = Promise.withResolvers<void>();
      vi.spyOn(store as unknown as { writeState(payload: string): Promise<void> }, "writeState")
        .mockImplementationOnce(async () => {
          firstWriteStarted.resolve();
          await failFirstWrite.promise;
          throw new Error("older persistence failed");
        })
        .mockResolvedValueOnce();

      const firstUpdate = store.updateTab({ ...initial.tabs[0]!, prefix: "obsolete/" });
      await firstWriteStarted.promise;
      const latestTab = { ...initial.tabs[0]!, prefix: "latest/" };
      const latestUpdate = store.updateTab(latestTab);
      failFirstWrite.resolve();

      await expect(firstUpdate).rejects.toThrow("older persistence failed");
      const updated = await latestUpdate;

      expect(updated.tabs[0]?.prefix).toBe("latest/");
      expect(store.snapshot).toEqual(updated);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("repairs permissive existing state file permissions after load", async () => {
    const { root, paths } = await tempPaths();
    try {
      await writeFile(
        paths.stateFile,
        JSON.stringify({
          activeTabId: "tab_permissive",
          tabs: [{ id: "tab_permissive", bucket: "bucket", prefix: "logs/", loaded: true }],
        }),
      );
      await chmod(paths.stateFile, 0o644);

      const store = new StateStore(paths);
      const state = await store.load();

      expect(state.activeTabId).toBe("tab_permissive");
      expect(state.tabs[0]?.loaded).toBe(false);
      expect((await stat(paths.stateFile)).mode & 0o777).toBe(0o600);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("ignores unsupported future state schemas without rewriting the file on load", async () => {
    const { root, paths } = await tempPaths();
    try {
      const futureState = JSON.stringify(
        {
          schemaVersion: 2,
          activeTabId: "tab_future",
          tabs: [
            {
              id: "tab_future",
              connectionId: "conn_future",
              bucket: "future",
              prefix: "logs/",
              loaded: true,
            },
          ],
          layout: {
            inspectorOpen: false,
            transferDrawerOpen: false,
            diagnosticsOpen: true,
          },
        },
        null,
        2,
      );
      await writeFile(paths.stateFile, futureState);

      const store = new StateStore(paths);
      const state = await store.load();

      expect(state.schemaVersion).toBe(1);
      expect(state.tabs).toHaveLength(1);
      expect(state.tabs[0]?.id).not.toBe("tab_future");
      expect(state.tabs[0]?.bucket).toBeUndefined();
      expect(state.layout).toEqual({
        inspectorOpen: true,
        transferDrawerOpen: true,
        diagnosticsOpen: false,
      });
      expect(await readFile(paths.stateFile, "utf8")).toBe(futureState);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
