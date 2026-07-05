import { describe, expect, it } from "vitest";
import { mergeRecentReports } from "./reportPersistence.js";
import { makeReport } from "./reportPersistenceTestHarness.js";

describe("operation report restored error normalization", () => {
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
});
