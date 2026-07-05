import { describe, expect, it } from "vitest";
import { normalizeError } from "./errors.js";

describe("normalizeError provider metadata", () => {
  it("drops malformed provider request metadata", () => {
    const malformed = normalizeError({
      name: "ProviderError",
      message: "provider returned malformed metadata",
      $metadata: {
        httpStatusCode: 42,
        requestId: "",
        extendedRequestId: 123,
        attempts: 1.5,
      },
    });
    const invalidNegativeRetry = normalizeError({
      name: "ProviderError",
      message: "provider returned negative attempts",
      $metadata: {
        httpStatusCode: 200.5,
        requestId: "REQ-NEGATIVE",
        attempts: -1,
      },
    });
    const validZeroRetry = normalizeError({
      name: "ProviderError",
      message: "provider returned valid metadata",
      $metadata: {
        httpStatusCode: 503,
        extendedRequestId: "EXT-VALID",
        attempts: 0,
      },
    });
    const fallbackRequestId = normalizeError({
      name: "ProviderError",
      message: "provider returned fallback request metadata",
      $metadata: {
        requestId: " ",
        extendedRequestId: " EXT-FALLBACK ",
        attempts: 2,
      },
    });
    const firstAttemptOnly = normalizeError({
      name: "ProviderError",
      message: "provider did not retry",
      $metadata: {
        attempts: 1,
      },
    });

    expect(malformed).toEqual(
      expect.objectContaining({
        category: "unknown",
        httpStatus: undefined,
        providerRequestId: undefined,
        retryCount: undefined,
      }),
    );
    expect(invalidNegativeRetry).toEqual(
      expect.objectContaining({
        category: "unknown",
        httpStatus: undefined,
        providerRequestId: "REQ-NEGATIVE",
        retryCount: undefined,
      }),
    );
    expect(validZeroRetry).toEqual(
      expect.objectContaining({
        category: "throttling",
        httpStatus: 503,
        providerRequestId: "EXT-VALID",
        retryCount: 0,
      }),
    );
    expect(fallbackRequestId).toEqual(
      expect.objectContaining({
        category: "unknown",
        providerRequestId: "EXT-FALLBACK",
        retryCount: 1,
      }),
    );
    expect(firstAttemptOnly.retryCount).toBe(0);
  });

  it("redacts raw details", () => {
    const result = normalizeError({
      name: "Unknown",
      message: "aws_secret_access_key = super-secret",
      headers: {
        Authorization: "Bearer header-secret",
      },
      secret_access_key: "snake-secret",
    });

    expect(result.redactedDetail).not.toContain("super-secret");
    expect(result.redactedDetail).not.toContain("header-secret");
    expect(result.redactedDetail).not.toContain("snake-secret");
  });

  it("preserves unknown provider messages while keeping redacted diagnostics", () => {
    const result = normalizeError({
      name: "ProviderError",
      message: "provider returned a custom failure",
      $metadata: {
        extendedRequestId: "EXT-REQ",
      },
    });

    expect(result).toEqual(
      expect.objectContaining({
        category: "unknown",
        message: "provider returned a custom failure",
        providerRequestId: "EXT-REQ",
        hint: "Open diagnostics for the redacted provider detail.",
      }),
    );
  });

  it("redacts secret material from unknown provider messages", () => {
    const result = normalizeError({
      name: "ProviderError",
      message: "provider failed with secretAccessKey=RAW_SECRET while keeping context",
    });

    expect(result).toEqual(
      expect.objectContaining({
        category: "unknown",
        message: "provider failed with secretAccessKey=[REDACTED] while keeping context",
      }),
    );
    expect(result.message).not.toContain("RAW_SECRET");
    expect(result.redactedDetail).not.toContain("RAW_SECRET");
  });

  it("falls back to stringifying primitive unknown provider errors", () => {
    const result = normalizeError("provider returned something unexpected");

    expect(result).toEqual(
      expect.objectContaining({
        category: "unknown",
        message: "provider returned something unexpected",
        hint: "Open diagnostics for the redacted provider detail.",
      }),
    );
  });
});
