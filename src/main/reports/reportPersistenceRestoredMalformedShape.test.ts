import { describe, expect, it } from "vitest";
import { mergeRecentReports } from "./reportPersistence.js";

describe("operation report malformed restored shape normalization", () => {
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
});
