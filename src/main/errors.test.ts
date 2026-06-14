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

  it("extracts bucket region from AWS-style error fields and headers", () => {
    expect(
      normalizeError({
        name: "AuthorizationHeaderMalformed",
        message: "wrong region",
        Region: "eu-west-1",
      }).correctRegion,
    ).toBe("eu-west-1");
    expect(
      normalizeError({
        name: "PermanentRedirect",
        message: "bucket is in another region",
        $response: {
          headers: {
            "x-amz-bucket-region": "ap-southeast-2",
          },
        },
      }).correctRegion,
    ).toBe("ap-southeast-2");
    const genericRegion = normalizeError({
      name: "ProviderError",
      message: "region mismatch",
      $response: {
        headers: {
          "x-amz-bucket-region": ["eu-central-1"],
        },
      },
    });
    expect(genericRegion.category).toBe("region-mismatch");
    expect(genericRegion.correctRegion).toBe("eu-central-1");
    expect(
      normalizeError({
        name: "PermanentRedirect",
        message: "bucket is in another region",
        $response: {
          headers: {
            "X-Amz-Bucket-Region": "us-west-2",
          },
        },
      }).correctRegion,
    ).toBe("us-west-2");
    expect(
      normalizeError({
        name: "AuthorizationHeaderMalformed",
        message: "wrong region",
        BucketRegion: 123 as unknown as string,
        Region: " ",
      }).correctRegion,
    ).toBeUndefined();
    expect(
      normalizeError({
        name: "PermanentRedirect",
        message: "bucket is in another region",
        $response: {
          headers: {
            "x-amz-bucket-region": [" eu-west-3 "],
          },
        },
      }).correctRegion,
    ).toBe("eu-west-3");
    expect(
      normalizeError({
        name: "PermanentRedirect",
        message: "bucket is in another region",
        $response: {
          headers: {
            date: "Fri, 12 Jun 2026 10:00:00 GMT",
            "x-amz-bucket-region": [" ", 123, " eu-north-1 "],
          },
        },
      }).correctRegion,
    ).toBe("eu-north-1");
    expect(
      normalizeError({
        name: "PermanentRedirect",
        message: "bucket is in another region",
        $response: {
          headers: {
            date: "Fri, 12 Jun 2026 10:00:00 GMT",
          },
        },
      }).correctRegion,
    ).toBeUndefined();
    expect(
      normalizeError({
        name: "PermanentRedirect",
        message: "bucket is in another region",
        $response: {
          headers: {
            "x-amz-bucket-region": [" ", 123],
          },
        },
      }).correctRegion,
    ).toBeUndefined();
  });

  it("gives custom CA bundle failures a path-focused TLS hint", () => {
    const result = normalizeError(new Error("Custom CA bundle could not be read: /tmp/ca.pem"));

    expect(result).toEqual(
      expect.objectContaining({
        category: "tls",
        message: "The configured custom CA bundle could not be read.",
        hint: expect.stringContaining("custom CA bundle path"),
      }),
    );
  });

  it.each([
    [{ name: "Error", code: "ECONNRESET", message: "socket hang up" }, "ECONNRESET"],
    [{ name: "TimeoutError", message: "connect timed out" }, "connect timed out"],
    [{ name: "Error", code: "EAI_AGAIN", message: "temporary DNS failure" }, "EAI_AGAIN"],
    [{ name: "Error", code: "EHOSTUNREACH", message: "No route to host" }, "EHOSTUNREACH"],
    [{ name: "Error", code: "ENETUNREACH", message: "Network unreachable" }, "ENETUNREACH"],
    [{ name: "Error", code: "ECONNABORTED", message: "socket aborted" }, "ECONNABORTED"],
    [{ name: "Error", code: "EPIPE", message: "broken pipe" }, "EPIPE"],
    [{ name: "Error", code: "ETIMEDOUT", message: "provider did not respond" }, "ETIMEDOUT"],
  ])("maps transport failure %s to endpoint guidance", (error, marker) => {
    const result = normalizeError(error, "list prefix");

    expect(result).toEqual(
      expect.objectContaining({
        category: "network",
        title: "Endpoint unreachable",
        hint: expect.stringContaining("proxy environment variables"),
      }),
    );
    expect(result.redactedDetail).toContain(marker);
  });

  it("maps nested Linux socket failures to endpoint guidance", () => {
    const result = normalizeError(
      {
        name: "ProviderError",
        message: "request failed",
        cause: {
          cause: {
            code: "EHOSTUNREACH",
            message: "No route to host",
          },
        },
      },
      "test connection",
    );

    expect(result).toEqual(
      expect.objectContaining({
        category: "network",
        message: "Bucky could not reach the endpoint.",
        hint: expect.stringContaining("network"),
      }),
    );
    expect(result.redactedDetail).toContain("EHOSTUNREACH");
  });

  it("does not treat incidental dns substrings in local paths as network failures", () => {
    const error = Object.assign(
      new Error("ENAMETOOLONG: name too long, lstat '/tmp/bucky-probe-error-slzdns/file'"),
      { code: "ENAMETOOLONG" },
    );
    const result = normalizeError(error, "download object");

    expect(result).toEqual(
      expect.objectContaining({
        category: "unknown",
        title: "Provider error",
        message: expect.stringContaining("ENAMETOOLONG"),
      }),
    );
  });

  it("maps wrapped transport causes to endpoint guidance", () => {
    const cause = Object.assign(new Error("connect ETIMEDOUT 10.0.0.1:9000"), {
      code: "ETIMEDOUT",
    });
    const result = normalizeError(new Error("Provider request failed", { cause }), "download");
    const numericCodeCause = Object.assign(new Error("connect ECONNREFUSED 10.0.0.1:9000"), {
      code: 111,
    });
    const numericCodeResult = normalizeError(
      new Error("Provider request failed", { cause: numericCodeCause }),
      "download",
    );

    expect(result).toEqual(
      expect.objectContaining({
        category: "network",
        message: "Bucky could not reach the endpoint.",
      }),
    );
    expect(numericCodeResult).toEqual(
      expect.objectContaining({
        category: "network",
        message: "Bucky could not reach the endpoint.",
      }),
    );
  });

  it("maps non-Error wrapped transport causes to endpoint guidance", () => {
    const result = normalizeError(
      {
        name: "ProviderError",
        message: "request failed",
        cause: {
          code: "ENOTFOUND",
          message: "DNS lookup failed",
        },
      },
      "list prefix",
    );

    expect(result).toEqual(
      expect.objectContaining({
        category: "network",
        hint: expect.stringContaining("endpoint URL"),
      }),
    );
  });

  it("maps nested non-Error wrapped transport causes to endpoint guidance", () => {
    const result = normalizeError(
      {
        name: "ProviderError",
        message: "request failed",
        cause: {
          code: null,
          message: "outer provider wrapper",
          cause: {
            message: null,
            code: "ENOTFOUND",
            cause: "nested DNS lookup failed",
          },
        },
      },
      "list prefix",
    );

    expect(result).toEqual(
      expect.objectContaining({
        category: "network",
        hint: expect.stringContaining("endpoint URL"),
      }),
    );
    expect(result.redactedDetail).toContain("nested DNS lookup failed");
    expect(result.redactedDetail).toContain("ENOTFOUND");

    const metadataLess = normalizeError(
      {
        name: "ProviderError",
        message: "request failed",
        cause: {
          cause: {
            cause: "connection refused by endpoint",
          },
        },
      },
      "list prefix",
    );

    expect(metadataLess).toEqual(
      expect.objectContaining({
        category: "network",
        hint: expect.stringContaining("endpoint URL"),
      }),
    );
    expect(metadataLess.redactedDetail).toContain("connection refused by endpoint");
  });

  it("maps primitive wrapped transport causes to endpoint guidance", () => {
    const result = normalizeError(
      {
        name: "ProviderError",
        message: "request failed",
        cause: "connection refused by endpoint",
      },
      "list prefix",
    );

    expect(result).toEqual(
      expect.objectContaining({
        category: "network",
        hint: expect.stringContaining("endpoint URL"),
      }),
    );
  });

  it.each([
    [
      { name: "Error", message: "self-signed certificate in certificate chain" },
      "TLS certificate problem",
    ],
    [{ name: "Error", message: "TLS handshake failed" }, "TLS certificate problem"],
  ])("maps certificate failures to CA guidance", (error, title) => {
    const result = normalizeError(error, "test connection");

    expect(result).toEqual(
      expect.objectContaining({
        category: "tls",
        title,
        hint: expect.stringContaining("custom CA bundle"),
      }),
    );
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

  it.each([
    ["list prefix", "s3:ListBucket"],
    ["list buckets", "s3:ListAllMyBuckets"],
    ["head bucket", "s3:HeadBucket"],
    ["download object", "s3:GetObject"],
    ["upload object", "s3:PutObject"],
    ["delete", "s3:DeleteObject"],
    ["tag-edit", "s3:PutObjectTagging"],
    ["metadata-rewrite", "s3:PutObject"],
    ["rename", "s3:DeleteObject"],
    ["unclassified operation", "specific S3 action"],
  ])("includes operation-specific IAM hints for %s", (operation, action) => {
    const result = normalizeError(
      {
        name: "AccessDenied",
        message: "Access denied",
        $metadata: { httpStatusCode: 403 },
      },
      operation,
    );

    expect(result.hint).toContain(action);
  });

  it("includes copy and cleanup permissions for rename and move access denials", () => {
    const result = normalizeError(
      {
        name: "AccessDenied",
        message: "Access denied",
        $metadata: { httpStatusCode: 403 },
      },
      "rename object",
    );

    expect(result.hint).toContain("CopyObject-style move permissions");
    expect(result.hint).toContain("s3:GetObject");
    expect(result.hint).toContain("s3:PutObject");
    expect(result.hint).toContain("s3:DeleteObject");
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
