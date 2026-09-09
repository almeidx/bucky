import { describe, expect, it } from "vitest";
import type { ErrorCategory, OperationId } from "../../shared/types.js";
import { mergeRecentReports, reportDrawerItems } from "./reportPersistence.js";
import { makeReport } from "./reportPersistenceTestHarness.js";

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function reportIds(reports: readonly { id: string }[]): string[] {
  return reports.map((report) => report.id);
}

function restoreOne(report: unknown) {
  return mergeRecentReports([report], [])[0];
}

function restoreDetailError(error: unknown) {
  const restored = restoreOne({
    ...makeReport("op_detail_error", "failed"),
    details: [{ key: "detail.txt", status: "failed", message: "detail failed", error }],
  });
  return restored?.details[0]?.error;
}

describe("operation report persistence helpers", () => {
  describe("terminal filtering and drawer composition", () => {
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

    it("keeps active reports in the drawer but out of recent history", () => {
      const running = makeReport("op_running", "running");
      const finished = makeReport("op_done", "succeeded");

      expect(reportIds(mergeRecentReports([running, finished], []))).toEqual(["op_done"]);
      expect(reportIds(reportDrawerItems([running, finished], []))).toEqual([
        "op_running",
        "op_done",
      ]);
    });

    it("enforces terminal history limits without hiding active reports", () => {
      const running = makeReport("op_running_limited", "running");
      const liveFinished = makeReport("op_live_limited", "succeeded");
      const restored = makeReport("op_restored_limited", "failed");

      expect(reportIds(reportDrawerItems([running, liveFinished], [restored], 2))).toEqual([
        "op_running_limited",
        "op_live_limited",
        "op_restored_limited",
      ]);
    });

    it("preserves retryable only for live drawer reports", () => {
      const liveRetryable = {
        ...makeReport("op_live_retry", "failed"),
        kind: "rename" as const,
        retryable: true,
        details: [
          { key: "old.txt", targetKey: "new.txt", status: "failed" as const, message: "No" },
        ],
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

  describe("malformed report rejection", () => {
    it.each([
      { label: "an empty id", overrides: { id: "", kind: "download" } },
      { label: "a blank id", overrides: { id: " ", kind: "download" } },
      { label: "an unknown kind", overrides: { id: "op_bad_kind", kind: "sync" } },
      {
        label: "an unknown status",
        overrides: { id: "op_bad_status", kind: "download", status: "paused" },
      },
    ])("drops a live or restored report with $label", ({ overrides }) => {
      const finished = makeReport("op_done", "succeeded");

      for (const status of ["running", "succeeded"]) {
        const malformed = { status, ...overrides };

        expect(reportIds(mergeRecentReports([malformed, finished], []))).toEqual(["op_done"]);
        expect(reportIds(mergeRecentReports([finished], [malformed]))).toEqual(["op_done"]);
        expect(reportIds(reportDrawerItems([malformed, finished], []))).toEqual(["op_done"]);
        expect(reportIds(reportDrawerItems([finished], [malformed]))).toEqual(["op_done"]);
      }
    });

    it.each([
      { label: "null", report: null },
      { label: "an array", report: [] },
    ])("drops a restored entry that is $label", ({ report }) => {
      const finished = makeReport("op_done", "succeeded");

      expect(reportIds(mergeRecentReports([report, finished], []))).toEqual(["op_done"]);
    });
  });

  describe("restored status and count recalculation", () => {
    it.each([
      {
        label: "a stale succeeded status with a failed detail",
        report: {
          ...makeReport("op_stale_failed", "succeeded"),
          details: [{ key: "blocked.txt", status: "failed", message: "Denied" }],
        },
        expected: {
          id: "op_stale_failed",
          status: "failed",
          itemCount: 1,
          succeeded: 0,
          failed: 1,
          canceled: 0,
        },
      },
      {
        label: "a stale succeeded status with a canceled detail",
        report: {
          ...makeReport("op_stale_canceled", "succeeded"),
          details: [{ key: "canceled.txt", status: "canceled", message: "Canceled" }],
        },
        expected: {
          id: "op_stale_canceled",
          status: "canceled",
          itemCount: 1,
          succeeded: 0,
          failed: 0,
          canceled: 1,
        },
      },
      {
        label: "a stale succeeded status with a skipped detail",
        report: {
          ...makeReport("op_stale_skipped", "succeeded"),
          details: [{ key: "skipped.txt", status: "skipped", message: "Skipped" }],
        },
        expected: {
          id: "op_stale_skipped",
          status: "skipped",
          itemCount: 1,
          succeeded: 0,
          failed: 0,
          canceled: 0,
        },
      },
      {
        label: "a stale failed status with succeeded and skipped details",
        report: {
          ...makeReport("op_mixed_skipped", "failed"),
          details: [
            { key: "done.txt", status: "succeeded", message: "Done" },
            { key: "skipped.txt", status: "skipped", message: "Skipped" },
          ],
        },
        expected: {
          id: "op_mixed_skipped",
          status: "succeeded",
          itemCount: 2,
          succeeded: 1,
          failed: 0,
          canceled: 0,
        },
      },
      {
        label: "a listing failure the detail rows do not carry",
        report: {
          ...makeReport("op_listing_failed", "failed"),
          itemCount: 1,
          succeeded: 1,
          failed: 1,
          canceled: 0,
          details: [{ key: "prefix/a.txt", status: "succeeded", message: "Downloaded" }],
        },
        expected: {
          id: "op_listing_failed",
          status: "failed",
          itemCount: 1,
          succeeded: 1,
          failed: 1,
          canceled: 0,
        },
      },
      {
        label: "a cancellation after the only detail succeeded",
        report: {
          ...makeReport("op_canceled_after_progress", "canceled"),
          itemCount: 1,
          succeeded: 1,
          failed: 0,
          canceled: 0,
          details: [{ key: "prefix/a.txt", status: "succeeded", message: "Downloaded" }],
        },
        expected: {
          id: "op_canceled_after_progress",
          status: "canceled",
          itemCount: 1,
          succeeded: 1,
          failed: 0,
          canceled: 0,
        },
      },
    ])("reconciles $label", ({ report, expected }) => {
      expect(restoreOne(report)).toEqual(expect.objectContaining(expected));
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
  });

  describe("malformed restored shapes", () => {
    it.each([
      {
        label: "fractional, NaN and non-numeric aggregate counts with non-array details",
        report: {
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
        },
        expected: {
          id: "op_counts",
          itemCount: 4,
          succeeded: 2,
          failed: 0,
          canceled: 0,
          details: [],
        },
      },
      {
        label: "non-string timestamps, a non-string summary and unusable detail rows",
        report: {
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
              error: { category: "not-a-category", message: "should be dropped" },
            },
            { status: "failed", key: "", message: "empty key should be dropped" },
            {
              status: "failed",
              key: "bad-error-category.txt",
              message: "failed with malformed error metadata",
              error: { category: "not-a-category", message: "should be dropped" },
            },
            {
              status: "canceled",
              key: "cancel.txt",
              targetKey: "",
              message: "session_token = should-not-persist",
              error: null,
            },
          ],
        },
        expected: {
          id: "op_malformed_details",
          summary: "",
          status: "failed",
          itemCount: 2,
          succeeded: 0,
          failed: 1,
          canceled: 1,
          details: [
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
          ],
        },
      },
      {
        label: "unparsable timestamps",
        report: {
          ...makeReport("op_bad_timestamps", "succeeded"),
          createdAt: "not-a-date",
          updatedAt: " ",
        },
        expected: { id: "op_bad_timestamps" },
      },
    ])("tolerates $label", ({ report, expected }) => {
      const restored = restoreOne(report);

      expect(restored).toEqual(expect.objectContaining(expected));
      expect(restored?.createdAt).toMatch(ISO_TIMESTAMP);
      expect(restored?.updatedAt).toMatch(ISO_TIMESTAMP);
      expect(Date.parse(restored!.createdAt)).not.toBeNaN();
      expect(Date.parse(restored!.updatedAt)).not.toBeNaN();
    });
  });

  describe("restored redaction", () => {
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

      const report = restoreOne(restored);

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

      const report = restoreOne(restored);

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
  });

  describe("restored provider error metadata", () => {
    it.each([
      {
        label: "an out-of-range http status and a negative retry count",
        error: {
          category: "unknown",
          title: "Provider error",
          message: "bad metadata",
          hint: "Open diagnostics",
          httpStatus: 42,
          providerRequestId: "REQ_BAD_STATUS",
          retryCount: -1,
        },
        expected: expect.objectContaining({
          providerRequestId: "REQ_BAD_STATUS",
          httpStatus: undefined,
          retryCount: undefined,
        }),
      },
      {
        label: "fractional numbers and non-string provider metadata",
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
        expected: expect.objectContaining({
          httpStatus: undefined,
          redactedDetail: undefined,
          providerRequestId: undefined,
          retryCount: undefined,
          correctRegion: undefined,
        }),
      },
      {
        label: "plausible metadata padded with whitespace",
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
        expected: expect.objectContaining({
          redactedDetail: "X-Amz-Signature=[REDACTED]",
          httpStatus: 503,
          title: "Provider error",
          message: "good metadata",
          hint: "Open diagnostics",
          providerRequestId: "REQ_OK",
          retryCount: 0,
          correctRegion: undefined,
        }),
      },
      {
        label: "a missing title",
        error: {
          category: "unknown",
          message: "Provider failed",
          hint: "Open diagnostics",
        },
        expected: undefined,
      },
      {
        label: "a blank message",
        error: {
          category: "unknown",
          title: "Provider error",
          message: " ",
          hint: "Open diagnostics",
        },
        expected: undefined,
      },
      {
        label: "an unknown category",
        error: {
          category: "not-a-category",
          title: "Provider error",
          message: "Provider failed",
          hint: "Open diagnostics",
        },
        expected: undefined,
      },
      {
        label: "complete user-facing text needing redaction",
        error: {
          category: "unknown",
          title: "Provider error",
          message: "Authorization: secret-header",
          hint: "Open diagnostics",
        },
        expected: expect.objectContaining({
          category: "unknown",
          title: "Provider error",
          message: "Authorization: [REDACTED]",
          hint: "Open diagnostics",
        }),
      },
    ])("normalizes a restored detail error with $label", ({ error, expected }) => {
      expect(restoreDetailError(error)).toEqual(expected);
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

      const report = restoreOne(restored);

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
  });
});
