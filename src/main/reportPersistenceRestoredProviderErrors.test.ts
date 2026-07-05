import { describe, expect, it } from "vitest";
import { mergeRecentReports } from "./reportPersistence.js";
import { makeReport } from "./reportPersistenceTestHarness.js";

describe("operation report restored provider errors", () => {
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
});
