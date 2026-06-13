import { describe, expect, it } from "vitest";
import type { ErrorCategory, OperationId, OperationReport } from "../shared/types.js";
import { mergeRecentReports, reportDrawerItems } from "./reportPersistence.js";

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
          { id: "op_bad_live_kind", kind: "upload", status: "running" },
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

  it("normalizes restored terminal reports and redacts persisted report text", () => {
    const restored = {
      id: "op_restored",
      kind: "rename",
      status: "failed",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary:
        "Failed https://example.test/object?X-Amz-Signature=abcdef&X-Amz-Credential=AKIA&AWSAccessKeyId=RAWKEY",
      itemCount: 99,
      succeeded: 99,
      failed: 0,
      canceled: 4,
      details: [
        {
          key: "source.txt",
          targetKey: "target.txt",
          status: "failed",
          message: "aws_secret_access_key = should-not-persist",
          error: {
            category: "access-denied",
            title: "Denied",
            message: "Authorization: secret-header",
            hint: "Retry",
            redactedDetail:
              "broken://object X-Amz-Signature=rawsig&AWSAccessKeyId=RAWKEY&Signature=legacy",
            httpStatus: 403,
            providerRequestId: "request-1",
            retryCount: 2,
          },
        },
        { key: "skip.txt", status: "skipped", message: "Skipped" },
        { key: "bad.txt", status: "running", message: "Bad detail" },
      ],
    };

    const [report] = mergeRecentReports([restored], []);

    expect(report).toEqual(
      expect.objectContaining({
        id: "op_restored",
        kind: "rename",
        status: "failed",
        createdAt: "2026-06-06T00:00:00.000Z",
        updatedAt: "2026-06-06T00:00:01.000Z",
        itemCount: 2,
        succeeded: 0,
        failed: 1,
        canceled: 0,
      }),
    );
    expect(report?.summary).toContain("X-Amz-Signature=[REDACTED]");
    expect(report?.summary).toContain("X-Amz-Credential=[REDACTED]");
    expect(report?.summary).toContain("AWSAccessKeyId=[REDACTED]");
    expect(report?.details[0]).toEqual(
      expect.objectContaining({
        key: "source.txt",
        targetKey: "target.txt",
        status: "failed",
        message: "aws_secret_access_key = [REDACTED]",
        error: expect.objectContaining({
          category: "access-denied",
          message: "Authorization: [REDACTED]",
          redactedDetail:
            "broken://object X-Amz-Signature=[REDACTED]&AWSAccessKeyId=[REDACTED]&Signature=[REDACTED]",
          httpStatus: 403,
          providerRequestId: "request-1",
          retryCount: 2,
        }),
      }),
    );
    expect(report?.details.map((detail) => detail.key)).toEqual(["source.txt", "skip.txt"]);
  });

  it("preserves every normalized diagnostic category in restored report details", () => {
    const categories: ErrorCategory[] = [
      "access-denied",
      "not-found",
      "signature",
      "credentials-unavailable",
      "session-expired",
      "region-mismatch",
      "throttling",
      "clock-skew",
      "network",
      "tls",
      "invalid-object-state",
      "precondition-failed",
      "partial-batch",
      "unknown",
    ];
    const restored = {
      ...makeReport("op_error_categories", "failed"),
      itemCount: categories.length,
      failed: categories.length,
      details: categories.map((category) => ({
        key: `${category}.txt`,
        status: "failed" as const,
        message: `${category} failed`,
        error: {
          category,
          title: category,
          message: `${category} detail`,
          hint: `${category} hint`,
          correctRegion: category === "region-mismatch" ? " eu-west-1 " : undefined,
        },
      })),
    };

    const [report] = mergeRecentReports([restored], []);

    expect(report).toEqual(
      expect.objectContaining({
        id: "op_error_categories",
        status: "failed",
        itemCount: categories.length,
        failed: categories.length,
      }),
    );
    expect(report?.details.map((detail) => detail.error?.category)).toEqual(categories);
    expect(
      report?.details.find((detail) => detail.error?.category === "region-mismatch")?.error
        ?.correctRegion,
    ).toBe("eu-west-1");
  });

  it("trims restored report text without trimming object keys", () => {
    const restored = {
      ...makeReport("op_trimmed_report_text", "failed"),
      summary:
        "  Failed https://example.test/object?X-Amz-Signature=abcdef&X-Amz-Credential=AKIA  ",
      details: [
        {
          key: "  literal key.txt  ",
          targetKey: "  literal target.txt  ",
          status: "failed" as const,
          message: "  Authorization: secret-header  ",
        },
      ],
    };

    const [report] = mergeRecentReports([restored], []);

    expect(report).toEqual(
      expect.objectContaining({
        summary:
          "Failed https://example.test/object?X-Amz-Signature=[REDACTED]&X-Amz-Credential=[REDACTED]",
      }),
    );
    expect(report?.details[0]).toEqual(
      expect.objectContaining({
        key: "  literal key.txt  ",
        targetKey: "  literal target.txt  ",
        message: "Authorization: [REDACTED]",
      }),
    );
  });

  it("drops implausible restored provider error metadata", () => {
    const restored = {
      ...makeReport("op_bad_provider_metadata", "failed"),
      details: [
        {
          key: "bad-status.txt",
          status: "failed" as const,
          message: "provider metadata was corrupt",
          error: {
            category: "unknown",
            title: "Provider error",
            message: "bad metadata",
            hint: "Open diagnostics",
            httpStatus: 42,
            providerRequestId: "REQ_BAD_STATUS",
            retryCount: -1,
          },
        },
        {
          key: "fractional-status.txt",
          status: "failed" as const,
          message: "provider metadata was fractional",
          error: {
            category: "unknown",
            title: "Provider error",
            message: "fractional metadata",
            hint: "Open diagnostics",
            httpStatus: 200.5,
            redactedDetail: 123,
            providerRequestId: 456,
            retryCount: 1.5,
            correctRegion: [],
          },
        },
        {
          key: "good-status.txt",
          status: "failed" as const,
          message: "provider metadata was usable",
          error: {
            category: "unknown",
            title: " Provider error ",
            message: " good metadata ",
            hint: " Open diagnostics ",
            redactedDetail: " X-Amz-Signature=rawsig ",
            httpStatus: 503,
            providerRequestId: " REQ_OK ",
            retryCount: 0,
            correctRegion: " ",
          },
        },
      ],
    };

    const [report] = mergeRecentReports([restored], []);

    expect(report?.details[0]?.error).toEqual(
      expect.objectContaining({
        providerRequestId: "REQ_BAD_STATUS",
        httpStatus: undefined,
        retryCount: undefined,
      }),
    );
    expect(report?.details[1]?.error).toEqual(
      expect.objectContaining({
        httpStatus: undefined,
        redactedDetail: undefined,
        providerRequestId: undefined,
        retryCount: undefined,
        correctRegion: undefined,
      }),
    );
    expect(report?.details[2]?.error).toEqual(
      expect.objectContaining({
        redactedDetail: "X-Amz-Signature=[REDACTED]",
        httpStatus: 503,
        title: "Provider error",
        message: "good metadata",
        hint: "Open diagnostics",
        providerRequestId: "REQ_OK",
        retryCount: 0,
        correctRegion: undefined,
      }),
    );
  });

  it("drops restored report errors with incomplete user-facing text", () => {
    const restored = {
      ...makeReport("op_incomplete_errors", "failed"),
      details: [
        {
          key: "missing-title.txt",
          status: "failed" as const,
          message: "failed with missing title",
          error: {
            category: "unknown",
            message: "Provider failed",
            hint: "Open diagnostics",
          },
        },
        {
          key: "blank-message.txt",
          status: "failed" as const,
          message: "failed with blank message",
          error: {
            category: "unknown",
            title: "Provider error",
            message: " ",
            hint: "Open diagnostics",
          },
        },
        {
          key: "valid.txt",
          status: "failed" as const,
          message: "failed with complete error",
          error: {
            category: "unknown",
            title: "Provider error",
            message: "Authorization: secret-header",
            hint: "Open diagnostics",
          },
        },
      ],
    };

    const [report] = mergeRecentReports([restored], []);

    expect(report?.details.map((detail) => detail.error)).toEqual([
      undefined,
      undefined,
      expect.objectContaining({
        category: "unknown",
        title: "Provider error",
        message: "Authorization: [REDACTED]",
        hint: "Open diagnostics",
      }),
    ]);
  });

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

  it("tolerates malformed restored report, detail, and error shapes", () => {
    const countOnly = {
      id: "op_counts",
      kind: "delete",
      status: "succeeded",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: "delete finished",
      itemCount: 4.9,
      succeeded: 2.2,
      failed: Number.NaN,
      canceled: "bad",
      details: "not-an-array",
    };
    const malformedDetails = {
      id: "op_malformed_details",
      kind: "download",
      status: "failed",
      createdAt: 123,
      updatedAt: null,
      summary: { message: "not a string" },
      itemCount: 99,
      succeeded: 99,
      failed: 99,
      canceled: 99,
      details: [
        null,
        [],
        {
          status: "failed",
          key: 123,
          message: ["bad"],
          error: {
            category: "not-a-category",
            message: "should be dropped",
          },
        },
        { status: "failed", key: "", message: "empty key should be dropped" },
        {
          status: "failed",
          key: "bad-error-category.txt",
          message: "failed with malformed error metadata",
          error: {
            category: "not-a-category",
            message: "should be dropped",
          },
        },
        {
          status: "canceled",
          key: "cancel.txt",
          targetKey: "",
          message: "session_token = should-not-persist",
          error: null,
        },
      ],
    };

    const reports = mergeRecentReports([null, [], countOnly, malformedDetails], []);

    expect(reports).toHaveLength(2);
    expect(reports[0]).toEqual(
      expect.objectContaining({
        id: "op_counts",
        itemCount: 4,
        succeeded: 2,
        failed: 0,
        canceled: 0,
        details: [],
      }),
    );
    expect(reports[1]).toEqual(
      expect.objectContaining({
        id: "op_malformed_details",
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
        summary: "",
        status: "failed",
        itemCount: 2,
        succeeded: 0,
        failed: 1,
        canceled: 1,
      }),
    );
    expect(reports[1]?.details).toEqual([
      {
        key: "bad-error-category.txt",
        targetKey: undefined,
        status: "failed",
        message: "failed with malformed error metadata",
        error: undefined,
      },
      {
        key: "cancel.txt",
        targetKey: undefined,
        status: "canceled",
        message: "session_token = [REDACTED]",
        error: undefined,
      },
    ]);
    expect(Date.parse(reports[1]!.createdAt)).not.toBeNaN();
    expect(Date.parse(reports[1]!.updatedAt)).not.toBeNaN();
    expect(reports[1]?.createdAt).not.toBe("123");
    expect(reports[1]?.updatedAt).not.toBe("");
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
          { id: "op_bad_kind", kind: "upload", status: "succeeded" },
          { id: "op_bad_status", kind: "download", status: "paused" },
          makeReport("op_running", "running"),
          finished,
        ],
        [],
      ).map((report) => report.id),
    ).toEqual(["op_done"]);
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
