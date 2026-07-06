import { readFile, rm } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { StateStore } from "./stateStore.js";
import { tempPaths } from "./stateStoreTestHarness.js";
import type { OperationId, OperationReport } from "../../shared/types.js";

describe("StateStore recent report persistence", () => {
  it("persists only terminal recent operation reports", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      await store.load();
      await store.setRecentReports([
        makeReport("op_done", "succeeded"),
        makeReport("op_running", "running"),
        makeReport("op_failed", "failed"),
      ]);

      const reloaded = new StateStore(paths);
      const state = await reloaded.load();

      expect(state.recentReports.map((report) => report.id)).toEqual(["op_done", "op_failed"]);
      expect(state.recentReports.map((report) => report.status)).toEqual(["succeeded", "failed"]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("does not rewrite unchanged recent operation reports", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      await store.load();
      const reports = [makeReport("op_done", "succeeded")];
      await store.setRecentReports(reports);
      const rawBefore = await readFile(paths.stateFile, "utf8");

      const state = await store.setRecentReports(reports);
      const rawAfter = await readFile(paths.stateFile, "utf8");

      expect(state.recentReports.map((report) => report.id)).toEqual(["op_done"]);
      expect(rawAfter).toBe(rawBefore);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

function makeReport(id: string, status: OperationReport["status"]): OperationReport {
  return {
    id: id as OperationId,
    kind: "download",
    status,
    createdAt: "2026-06-06T00:00:00.000Z",
    updatedAt: "2026-06-06T00:00:01.000Z",
    summary: `${id} ${status}`,
    itemCount: 0,
    succeeded: status === "succeeded" ? 1 : 0,
    failed: status === "failed" ? 1 : 0,
    canceled: status === "canceled" ? 1 : 0,
    details: [],
  };
}
