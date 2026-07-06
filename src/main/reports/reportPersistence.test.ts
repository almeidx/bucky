import { describe, expect, it } from "vitest";
import type { OperationId } from "../../shared/types.js";
import { mergeRecentReports, reportDrawerItems } from "./reportPersistence.js";
import { makeReport } from "./reportPersistenceTestHarness.js";

describe("operation report persistence helpers", () => {
  it("persists terminal reports only and keeps newest live reports first", () => {
    const liveFinished = makeReport("op_live_done", "succeeded");
    const liveRunning = makeReport("op_live_running", "running");
    const persisted = makeReport("op_old_done", "failed");

    expect(mergeRecentReports([liveRunning, liveFinished], [persisted])).toEqual([
      liveFinished,
      persisted,
    ]);
  });

  it("combines live drawer reports with restored recent history without duplicates", () => {
    const running = makeReport("op_running", "running");
    const finished = makeReport("op_finished", "succeeded");
    const staleSameId = { ...finished, summary: "old summary" };
    const older = makeReport("op_older", "failed");

    expect(reportDrawerItems([running, finished], [staleSameId, older])).toEqual([
      running,
      finished,
      older,
    ]);
  });

  it("preserves restored remote copy reports", () => {
    const copyReport = {
      ...makeReport("op_copy_done", "succeeded"),
      kind: "copy" as const,
      summary: "Copy running: 1 copied.",
      details: [
        {
          key: "source.txt",
          targetKey: "copy/source.txt",
          status: "succeeded" as const,
          message: "Copied destination; original left untouched.",
        },
      ],
    };

    expect(mergeRecentReports([copyReport], [])[0]).toEqual(
      expect.objectContaining({
        id: "op_copy_done",
        kind: "copy",
        summary: "Copy running: 1 copied.",
      }),
    );
  });

  it("drops malformed live drawer reports and enforces the drawer limit", () => {
    const running = makeReport("op_running_limited", "running");
    const liveFinished = makeReport("op_live_limited", "succeeded");
    const restored = makeReport("op_restored_limited", "failed");

    expect(
      reportDrawerItems(
        [
          { id: "", kind: "download", status: "running" },
          { id: " ", kind: "download", status: "running" },
          { id: "op_bad_live_kind", kind: "sync", status: "running" },
          running,
          liveFinished,
        ],
        [restored],
        2,
      ).map((report) => report.id),
    ).toEqual(["op_running_limited", "op_live_limited"]);
  });

  it("does not repair live non-terminal detail-backed reports into recent terminal reports", () => {
    const runningWithDetails = {
      ...makeReport("op_running_with_details", "running"),
      itemCount: 1,
      succeeded: 1,
      failed: 0,
      canceled: 0,
      details: [{ key: "prefix/a.txt", status: "succeeded" as const, message: "Downloaded" }],
    };
    const cancelingWithDetails = {
      ...makeReport("op_canceling_with_details", "canceling"),
      itemCount: 1,
      succeeded: 0,
      failed: 1,
      canceled: 0,
      details: [{ key: "prefix/b.txt", status: "failed" as const, message: "Denied" }],
    };

    expect(reportDrawerItems([runningWithDetails, cancelingWithDetails], [])).toEqual([
      expect.objectContaining({
        id: "op_running_with_details",
        status: "running",
        succeeded: 1,
        failed: 0,
      }),
      expect.objectContaining({
        id: "op_canceling_with_details",
        status: "canceling",
        succeeded: 0,
        failed: 1,
      }),
    ]);
    expect(mergeRecentReports([runningWithDetails, cancelingWithDetails], [])).toEqual([]);
  });

  it("preserves retryable only for live drawer reports", () => {
    const liveRetryable = {
      ...makeReport("op_live_retry", "failed"),
      kind: "rename" as const,
      retryable: true,
      details: [{ key: "old.txt", targetKey: "new.txt", status: "failed" as const, message: "No" }],
    };
    const persistedRetryable = {
      ...liveRetryable,
      id: "op_old_retry" as OperationId,
    };
    const runningRetryable = {
      ...makeReport("op_running_retry", "running"),
      retryable: true,
      details: [{ key: "partial.txt", status: "failed" as const, message: "Still running" }],
    };
    const noFailedDetailsRetryable = {
      ...makeReport("op_no_failed_detail_retry", "failed"),
      retryable: true,
      details: [{ key: "done.txt", status: "succeeded" as const, message: "Done" }],
    };

    expect(
      reportDrawerItems(
        [liveRetryable, runningRetryable, noFailedDetailsRetryable],
        [persistedRetryable],
      ),
    ).toEqual([
      expect.objectContaining({ id: "op_live_retry", retryable: true }),
      expect.not.objectContaining({ id: "op_running_retry", retryable: true }),
      expect.not.objectContaining({ id: "op_no_failed_detail_retry", retryable: true }),
      expect.not.objectContaining({ retryable: true }),
    ]);
    expect(mergeRecentReports([liveRetryable], [])[0]).toEqual(
      expect.not.objectContaining({ retryable: true }),
    );
  });
});
