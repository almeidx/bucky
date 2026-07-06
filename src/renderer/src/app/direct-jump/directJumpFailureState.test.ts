import { describe, expect, it } from "vitest";
import type { NormalizedError } from "../../../../shared/types.js";
import { directJumpFailurePlan } from "./directJumpState.js";

describe("direct jump failure state", () => {
  it("builds direct-jump failure plans", () => {
    const normalizedError: NormalizedError = {
      category: "access-denied",
      title: "Permission denied",
      message: "The provider denied direct jump.",
      hint: "Check access.",
    };

    expect(
      directJumpFailurePlan("example-backups", "s3://logs/restricted", normalizedError),
    ).toEqual({
      failedBucket: "logs",
      normalizedError,
      regionAdoptionBucket: "logs",
      status: "The provider denied direct jump.",
    });
    expect(
      directJumpFailurePlan(
        "example-backups",
        "logs/restricted",
        new Error("Provider unavailable."),
      ),
    ).toEqual({
      failedBucket: "example-backups",
      normalizedError: undefined,
      regionAdoptionBucket: "example-backups",
      status: "Provider unavailable.",
    });
    expect(
      directJumpFailurePlan("example-backups", "s3:///restricted", "transport closed"),
    ).toEqual({
      failedBucket: "example-backups",
      normalizedError: undefined,
      regionAdoptionBucket: "",
      status: "Path jump failed.",
    });
  });
});
