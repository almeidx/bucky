import { describe, expect, it } from "vitest";
import { normalizeError } from "./errors.js";

describe("normalizeError", () => {
  it.each([
    ["AccessDenied", 403, "access-denied"],
    ["NoSuchKey", 404, "not-found"],
    ["SignatureDoesNotMatch", 400, "signature"],
    ["ExpiredToken", 400, "session-expired"],
    ["No stored credentials", 0, "credentials-unavailable"],
    ["PermanentRedirect", 301, "region-mismatch"],
    ["Custom CA bundle could not be read", 0, "tls"],
    ["SlowDown", 503, "throttling"],
    ["TooManyRequests", 429, "throttling"],
    ["RequestTimeTooSkewed", 403, "clock-skew"],
    ["InvalidObjectState", 403, "invalid-object-state"],
    ["PreconditionFailed", 412, "precondition-failed"],
  ])("maps %s to %s", (name, httpStatusCode, category) => {
    const result = normalizeError(
      {
        name,
        message: name,
        $metadata: {
          httpStatusCode,
          requestId: "req",
          attempts: 3,
        },
      },
      "test operation",
    );

    expect(result.category).toBe(category);
    expect(result.providerRequestId).toBe("req");
    expect(result.retryCount).toBe(2);
  });

  it("keeps already-normalized errors unchanged", () => {
    const normalized = normalizeError(
      {
        name: "NoSuchKey",
        message: "missing",
        $metadata: { httpStatusCode: 404, requestId: "REQ-MISSING" },
      },
      "head object",
    );

    expect(normalizeError(normalized, "direct jump")).toBe(normalized);
  });

  it("maps credential provider not-found failures to credential guidance", () => {
    const result = normalizeError(
      {
        name: "CredentialsProviderError",
        message: "Credential provider entry not found.",
        $metadata: { requestId: "REQ-CREDS" },
      },
      "test connection",
    );

    expect(result).toEqual(
      expect.objectContaining({
        category: "credentials-unavailable",
        providerRequestId: "REQ-CREDS",
        message: "No stored credentials are available for this connection.",
        hint: expect.stringContaining("Re-enter this connection's credentials"),
      }),
    );
  });

  it("maps invalid access key ids to actionable credential guidance before generic 403 handling", () => {
    const result = normalizeError(
      {
        name: "InvalidAccessKeyId",
        message: "The AWS Access Key Id you provided does not exist in our records.",
        $metadata: { httpStatusCode: 403, requestId: "REQ-AUTH" },
      },
      "test connection",
    );

    expect(result).toEqual(
      expect.objectContaining({
        category: "signature",
        title: "Invalid access key",
        message: "The provider rejected the access key ID.",
        providerRequestId: "REQ-AUTH",
      }),
    );
    expect(result.hint).toContain("access key ID");
  });

  it.each([
    ["TooManyRequests", "Too many requests", 429],
    ["ProviderError", "Rate exceeded.", 400],
    ["LimitExceededException", "Request limit exceeded.", 403],
  ])("maps rate-limit response %s to throttling guidance", (name, message, httpStatusCode) => {
    const result = normalizeError(
      {
        name,
        message,
        $metadata: { httpStatusCode, requestId: "REQ-RATE-LIMIT" },
      },
      "list prefix",
    );

    expect(result).toEqual(
      expect.objectContaining({
        category: "throttling",
        title: "Provider throttled the request",
        providerRequestId: "REQ-RATE-LIMIT",
      }),
    );
    expect(result.hint).toContain("back off");
  });

  it.each([
    ["SignatureDoesNotMatch", "The calculated request signature did not match.", "signature"],
    ["ExpiredToken", "The provided token has expired.", "session-expired"],
    ["InvalidToken", "The provided session token is invalid.", "session-expired"],
    ["SlowDown", "Please reduce your request rate.", "throttling"],
    ["TooManyRequests", "Rate exceeded.", "throttling"],
    ["LimitExceededException", "Request limit exceeded.", "throttling"],
  ])(
    "prefers explicit %s classification over generic 403 access denial",
    (name, message, category) => {
      const result = normalizeError({
        name,
        message,
        $metadata: { httpStatusCode: 403 },
      });

      expect(result.category).toBe(category);
    },
  );

  it("maps raw HTTP 412 responses to object-changed retry guidance", () => {
    const result = normalizeError(
      {
        name: "ProviderError",
        message: "Conditional request failed",
        $metadata: {
          httpStatusCode: 412,
          requestId: "REQ-CONDITION",
        },
      },
      "rename object",
    );

    expect(result).toEqual(
      expect.objectContaining({
        category: "precondition-failed",
        title: "Object changed during operation",
        providerRequestId: "REQ-CONDITION",
      }),
    );
    expect(result.hint).toContain("Retry");
    expect(result.hint).toContain("original untouched");
  });
});
