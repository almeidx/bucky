import { describe, expect, it } from "vitest";
import type { NormalizedError } from "../../../shared/types.js";
import {
  bucketDiscoveryErrorMessage,
  normalizedProviderError,
  objectDetailsErrorMarksBucketError,
  userActionErrorMessage,
} from "./appHelpers.js";

describe("appHelpers error message exports", () => {
  it("narrows normalized provider errors by category and message shape", () => {
    const normalized: NormalizedError = {
      category: "network",
      title: "Network unavailable",
      message: "Cannot reach S3.",
      hint: "Check the endpoint.",
    };

    expect(normalizedProviderError(normalized)).toBe(normalized);
    expect(normalizedProviderError({ category: "network" })).toBeUndefined();
    expect(normalizedProviderError(new Error("Cannot reach S3."))).toBeUndefined();
    expect(normalizedProviderError(undefined)).toBeUndefined();
  });

  it("formats bucket discovery failures", () => {
    expect(
      bucketDiscoveryErrorMessage({
        category: "credentials-unavailable",
        message: "Credentials are missing.",
      }),
    ).toBe("Credentials are missing.");
    expect(bucketDiscoveryErrorMessage(new Error("Provider failed."))).toBe("Provider failed.");
    expect(bucketDiscoveryErrorMessage("closed")).toBe("Bucket discovery failed.");
  });

  it("marks provider-wide object detail failures as bucket errors", () => {
    expect(objectDetailsErrorMarksBucketError(normalized("region-mismatch"))).toBe(true);
    expect(objectDetailsErrorMarksBucketError(normalized("signature"))).toBe(true);
    expect(objectDetailsErrorMarksBucketError(normalized("not-found"))).toBe(false);
  });

  it("normalizes user action error messages", () => {
    expect(userActionErrorMessage(normalized("session-expired", " Session expired. "))).toBe(
      "Session expired.",
    );
    expect(userActionErrorMessage(new Error(" Disk full. "))).toBe("Disk full.");
    expect(userActionErrorMessage(" Permission denied. ")).toBe("Permission denied.");
    expect(userActionErrorMessage({})).toBe("Action failed.");
  });
});

function normalized(
  category: NormalizedError["category"],
  message = "Provider failed.",
): NormalizedError {
  return {
    category,
    title: "Provider failed",
    message,
    hint: "Try again.",
  };
}
