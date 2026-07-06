import { describe, expect, it } from "vitest";
import type { ErrorCategory } from "../../shared/types.js";
import { mergeRecentReports } from "./reportPersistence.js";
import { makeReport } from "./reportPersistenceTestHarness.js";

describe("operation report restored error categories", () => {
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
});
