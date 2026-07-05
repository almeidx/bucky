import { describe, expect, it } from "vitest";
import { mergeRecentReports } from "./reportPersistence.js";
import { makeReport } from "./reportPersistenceTestHarness.js";

describe("operation report restored shape normalization", () => {
  it("recalculates detail-backed report statuses when restored status is stale", () => {
    const staleFailed = {
      ...makeReport("op_stale_failed", "succeeded"),
      details: [{ key: "blocked.txt", status: "failed", message: "Denied" }],
    };
    const staleCanceled = {
      ...makeReport("op_stale_canceled", "succeeded"),
      details: [{ key: "canceled.txt", status: "canceled", message: "Canceled" }],
    };
    const staleSkipped = {
      ...makeReport("op_stale_skipped", "succeeded"),
      details: [{ key: "skipped.txt", status: "skipped", message: "Skipped" }],
    };
    const mixedSucceeded = {
      ...makeReport("op_mixed_skipped", "failed"),
      details: [
        { key: "done.txt", status: "succeeded", message: "Done" },
        { key: "skipped.txt", status: "skipped", message: "Skipped" },
      ],
    };

    const reports = mergeRecentReports(
      [staleFailed, staleCanceled, staleSkipped, mixedSucceeded],
      [],
    );

    expect(reports).toEqual([
      expect.objectContaining({
        id: "op_stale_failed",
        status: "failed",
        itemCount: 1,
        succeeded: 0,
        failed: 1,
        canceled: 0,
      }),
      expect.objectContaining({
        id: "op_stale_canceled",
        status: "canceled",
        itemCount: 1,
        succeeded: 0,
        failed: 0,
        canceled: 1,
      }),
      expect.objectContaining({
        id: "op_stale_skipped",
        status: "skipped",
        itemCount: 1,
        succeeded: 0,
        failed: 0,
        canceled: 0,
      }),
      expect.objectContaining({
        id: "op_mixed_skipped",
        status: "succeeded",
        itemCount: 2,
        succeeded: 1,
        failed: 0,
        canceled: 0,
      }),
    ]);
  });

  it("preserves coherent operation-level terminal status when detail rows do not carry it", () => {
    const listingFailure = {
      ...makeReport("op_listing_failed", "failed"),
      itemCount: 1,
      succeeded: 1,
      failed: 1,
      canceled: 0,
      details: [{ key: "prefix/a.txt", status: "succeeded" as const, message: "Downloaded" }],
    };
    const canceledAfterProgress = {
      ...makeReport("op_canceled_after_progress", "canceled"),
      itemCount: 1,
      succeeded: 1,
      failed: 0,
      canceled: 0,
      details: [{ key: "prefix/a.txt", status: "succeeded" as const, message: "Downloaded" }],
    };

    const reports = mergeRecentReports([listingFailure, canceledAfterProgress], []);

    expect(reports).toEqual([
      expect.objectContaining({
        id: "op_listing_failed",
        status: "failed",
        itemCount: 1,
        succeeded: 1,
        failed: 1,
        canceled: 0,
      }),
      expect.objectContaining({
        id: "op_canceled_after_progress",
        status: "canceled",
        itemCount: 1,
        succeeded: 1,
        failed: 0,
        canceled: 0,
      }),
    ]);
  });

  it("repairs unparsable restored report timestamps", () => {
    const [report] = mergeRecentReports(
      [
        {
          ...makeReport("op_bad_timestamps", "succeeded"),
          createdAt: "not-a-date",
          updatedAt: " ",
        },
      ],
      [],
    );

    expect(report).toEqual(
      expect.objectContaining({
        id: "op_bad_timestamps",
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      }),
    );
    expect(Date.parse(report!.createdAt)).not.toBeNaN();
    expect(Date.parse(report!.updatedAt)).not.toBeNaN();
    expect(report?.createdAt).not.toBe("not-a-date");
    expect(report?.updatedAt).not.toBe(" ");
  });

  it("drops malformed reports and active persisted reports", () => {
    const finished = makeReport("op_done", "succeeded");

    expect(
      mergeRecentReports(
        [
          { id: "", kind: "download", status: "succeeded" },
          { id: " ", kind: "download", status: "succeeded" },
          { id: "op_bad_kind", kind: "sync", status: "succeeded" },
          { id: "op_bad_status", kind: "download", status: "paused" },
          makeReport("op_running", "running"),
          finished,
        ],
        [],
      ).map((report) => report.id),
    ).toEqual(["op_done"]);
  });
});
