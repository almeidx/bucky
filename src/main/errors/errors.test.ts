import { describe, expect, it } from "vitest";
import { normalizeError } from "./errors.js";

const accessDenied = () => ({
  name: "AccessDenied",
  message: "Access denied",
  $metadata: { httpStatusCode: 403 },
});

const providerError = (overrides: Record<string, unknown>) => ({
  name: "ProviderError",
  message: "request failed",
  ...overrides,
});

const regionRedirect = (headers: Record<string, unknown>) => ({
  name: "PermanentRedirect",
  message: "bucket is in another region",
  $response: { headers },
});

const longPathError = (path: string) =>
  Object.assign(new Error(`ENAMETOOLONG: name too long, lstat '${path}'`), {
    code: "ENAMETOOLONG",
  });

describe("normalizeError", () => {
  describe("provider classification", () => {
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

  describe("access denied hints", () => {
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
      expect(normalizeError(accessDenied(), operation).hint).toContain(action);
    });

    it("includes copy and cleanup permissions for rename and move access denials", () => {
      const result = normalizeError(accessDenied(), "rename object");

      expect(result.hint).toContain("CopyObject-style move permissions");
      expect(result.hint).toContain("s3:GetObject");
      expect(result.hint).toContain("s3:PutObject");
      expect(result.hint).toContain("s3:DeleteObject");
    });
  });

  describe("provider metadata", () => {
    it.each([
      {
        label: "malformed status, blank request id and fractional attempts",
        metadata: {
          httpStatusCode: 42,
          requestId: "",
          extendedRequestId: 123,
          attempts: 1.5,
        },
        expected: {
          category: "unknown",
          httpStatus: undefined,
          providerRequestId: undefined,
          retryCount: undefined,
        },
      },
      {
        label: "fractional status and negative attempts",
        metadata: {
          httpStatusCode: 200.5,
          requestId: "REQ-NEGATIVE",
          attempts: -1,
        },
        expected: {
          category: "unknown",
          httpStatus: undefined,
          providerRequestId: "REQ-NEGATIVE",
          retryCount: undefined,
        },
      },
      {
        label: "valid status with zero retries",
        metadata: {
          httpStatusCode: 503,
          extendedRequestId: "EXT-VALID",
          attempts: 0,
        },
        expected: {
          category: "throttling",
          httpStatus: 503,
          providerRequestId: "EXT-VALID",
          retryCount: 0,
        },
      },
      {
        label: "blank request id falling back to the extended request id",
        metadata: {
          requestId: " ",
          extendedRequestId: " EXT-FALLBACK ",
          attempts: 2,
        },
        expected: {
          category: "unknown",
          providerRequestId: "EXT-FALLBACK",
          retryCount: 1,
        },
      },
      {
        label: "a single attempt reported as zero retries",
        metadata: { attempts: 1 },
        expected: { retryCount: 0 },
      },
    ])("normalizes $label", ({ metadata, expected }) => {
      const result = normalizeError(providerError({ $metadata: metadata }));

      expect(result).toEqual(expect.objectContaining(expected));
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
      const result = normalizeError(
        providerError({
          message: "provider returned a custom failure",
          $metadata: { extendedRequestId: "EXT-REQ" },
        }),
      );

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
      const result = normalizeError(
        providerError({
          message: "provider failed with secretAccessKey=RAW_SECRET while keeping context",
        }),
      );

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

  describe("region metadata", () => {
    it.each([
      {
        label: "an AWS-style Region field",
        error: {
          name: "AuthorizationHeaderMalformed",
          message: "wrong region",
          Region: "eu-west-1",
        },
        correctRegion: "eu-west-1",
      },
      {
        label: "a lowercase bucket-region header",
        error: regionRedirect({ "x-amz-bucket-region": "ap-southeast-2" }),
        correctRegion: "ap-southeast-2",
      },
      {
        label: "an array bucket-region header on a generic provider error",
        error: providerError({
          message: "region mismatch",
          $response: { headers: { "x-amz-bucket-region": ["eu-central-1"] } },
        }),
        correctRegion: "eu-central-1",
      },
      {
        label: "a mixed-case bucket-region header",
        error: regionRedirect({ "X-Amz-Bucket-Region": "us-west-2" }),
        correctRegion: "us-west-2",
      },
      {
        label: "a non-string BucketRegion beside a blank Region",
        error: {
          name: "AuthorizationHeaderMalformed",
          message: "wrong region",
          BucketRegion: 123 as unknown as string,
          Region: " ",
        },
        correctRegion: undefined,
      },
      {
        label: "a padded array bucket-region header",
        error: regionRedirect({ "x-amz-bucket-region": [" eu-west-3 "] }),
        correctRegion: "eu-west-3",
      },
      {
        label: "an array header whose first usable entry needs trimming",
        error: regionRedirect({
          date: "Fri, 12 Jun 2026 10:00:00 GMT",
          "x-amz-bucket-region": [" ", 123, " eu-north-1 "],
        }),
        correctRegion: "eu-north-1",
      },
      {
        label: "headers without a bucket-region entry",
        error: regionRedirect({ date: "Fri, 12 Jun 2026 10:00:00 GMT" }),
        correctRegion: undefined,
      },
      {
        label: "an array header with no usable entries",
        error: regionRedirect({ "x-amz-bucket-region": [" ", 123] }),
        correctRegion: undefined,
      },
    ])("extracts the bucket region from $label", ({ error, correctRegion }) => {
      const result = normalizeError(error);

      expect(result.correctRegion).toBe(correctRegion);
    });

    it("classifies a provider error carrying a bucket-region header as a region mismatch", () => {
      const result = normalizeError(
        providerError({
          message: "region mismatch",
          $response: { headers: { "x-amz-bucket-region": ["eu-central-1"] } },
        }),
      );

      expect(result.category).toBe("region-mismatch");
    });
  });

  describe("transport failures", () => {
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

    it.each([
      {
        label: "nested Linux socket failures",
        error: providerError({
          cause: { cause: { code: "EHOSTUNREACH", message: "No route to host" } },
        }),
        operation: "test connection",
        expected: {
          category: "network",
          message: "Bucky could not reach the endpoint.",
          hint: expect.stringContaining("network"),
        },
        detailContains: ["EHOSTUNREACH"],
      },
      {
        label: "a wrapped Error cause carrying a string code",
        error: new Error("Provider request failed", {
          cause: Object.assign(new Error("connect ETIMEDOUT 10.0.0.1:9000"), {
            code: "ETIMEDOUT",
          }),
        }),
        operation: "download",
        expected: {
          category: "network",
          message: "Bucky could not reach the endpoint.",
        },
      },
      {
        label: "a wrapped Error cause carrying a numeric code",
        error: new Error("Provider request failed", {
          cause: Object.assign(new Error("connect ECONNREFUSED 10.0.0.1:9000"), {
            code: 111,
          }),
        }),
        operation: "download",
        expected: {
          category: "network",
          message: "Bucky could not reach the endpoint.",
        },
      },
      {
        label: "a non-Error wrapped cause",
        error: providerError({ cause: { code: "ENOTFOUND", message: "DNS lookup failed" } }),
        operation: "list prefix",
        expected: {
          category: "network",
          hint: expect.stringContaining("endpoint URL"),
        },
      },
      {
        label: "a nested non-Error wrapped cause",
        error: providerError({
          cause: {
            code: null,
            message: "outer provider wrapper",
            cause: {
              message: null,
              code: "ENOTFOUND",
              cause: "nested DNS lookup failed",
            },
          },
        }),
        operation: "list prefix",
        expected: {
          category: "network",
          hint: expect.stringContaining("endpoint URL"),
        },
        detailContains: ["nested DNS lookup failed", "ENOTFOUND"],
      },
      {
        label: "a nested cause chain without codes or messages",
        error: providerError({
          cause: { cause: { cause: "connection refused by endpoint" } },
        }),
        operation: "list prefix",
        expected: {
          category: "network",
          hint: expect.stringContaining("endpoint URL"),
        },
        detailContains: ["connection refused by endpoint"],
      },
      {
        label: "a primitive wrapped cause",
        error: providerError({ cause: "connection refused by endpoint" }),
        operation: "list prefix",
        expected: {
          category: "network",
          hint: expect.stringContaining("endpoint URL"),
        },
      },
    ])("maps $label to endpoint guidance", ({ error, operation, expected, detailContains }) => {
      const result = normalizeError(error, operation);

      expect(result).toEqual(expect.objectContaining(expected));
      for (const marker of detailContains ?? []) {
        expect(result.redactedDetail).toContain(marker);
      }
    });

    it.each([
      ["tls", "/tmp/bucky-probe-error-TLSrz1/file"],
      ["dns", "/tmp/bucky-probe-error-slzdns/file"],
    ])("does not treat incidental %s substrings in local paths as remote failures", (_, path) => {
      const result = normalizeError(longPathError(path), "download object");

      expect(result).toEqual(
        expect.objectContaining({
          category: "unknown",
          title: "Provider error",
          message: expect.stringContaining("ENAMETOOLONG"),
        }),
      );
    });
  });

  describe("TLS failures", () => {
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
      [
        { name: "Error", message: "self-signed certificate in certificate chain" },
        "TLS certificate problem",
      ],
      [{ name: "Error", message: "TLS handshake failed" }, "TLS certificate problem"],
      [
        {
          name: "Error",
          code: "ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION",
          message: "ssl routines:tlsv1 alert protocol version",
        },
        "TLS certificate problem",
      ],
      [
        { name: "Error", code: "ERR_TLS_HANDSHAKE_TIMEOUT", message: "handshake timed out" },
        "TLS certificate problem",
      ],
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
  });
});
