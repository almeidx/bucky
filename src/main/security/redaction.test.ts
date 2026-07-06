import { describe, expect, it } from "vitest";
import { redact, redactUrl } from "./redaction.js";

describe("redaction choke point", () => {
  it("redacts provider signatures and secret material", () => {
    expect(redact("aws_secret_access_key = abc123\nX-Amz-Signature=deadbeef")).not.toContain(
      "abc123",
    );
    expect(
      redact({
        headers: {
          Authorization: "Bearer auth-secret",
          authorization: "AWS4-HMAC-SHA256 Credential=AKIA/20260606/us-east-1/s3/aws4_request",
        },
        secret_access_key: "snake-secret",
        aws_session_token: "session-secret",
      }),
    ).not.toMatch(/auth-secret|snake-secret|session-secret|AKIA/u);
    expect(redact("Authorization: Bearer header-secret\nok")).not.toContain("header-secret");
    expect(redactUrl("https://example.test/a?X-Amz-Signature=secret&x=1")).toContain(
      "X-Amz-Signature=%5BREDACTED%5D",
    );
    const urlWithUserInfo = redactUrl(
      "https://AKIA_IN_URL:RAW_PASSWORD@example.test/a?secret=RAW_QUERY&safe=1",
    );
    expect(urlWithUserInfo).not.toMatch(/AKIA_IN_URL|RAW_PASSWORD|RAW_QUERY/u);
    expect(urlWithUserInfo).toContain("safe=1");
  });

  it("redacts raw access key identifiers while preserving masked labels", () => {
    const result = redact({
      accessKeyId: "AKIA_FULL",
      AWSAccessKeyId: "AKIA_STRUCTURED",
      aws_access_key_id: "AKIA_INI",
      maskedAccessKeyId: "AKIA...MASKED",
    });

    expect(result).not.toContain("AKIA_FULL");
    expect(result).not.toContain("AKIA_STRUCTURED");
    expect(result).not.toContain("AKIA_INI");
    expect(result).toContain("AKIA...MASKED");
    expect(redact("aws_access_key_id = AKIA_FILE")).not.toContain("AKIA_FILE");
    expect(redactUrl("https://example.test/a?AWSAccessKeyId=AKIA_QUERY&Signature=sig")).toContain(
      "AWSAccessKeyId=%5BREDACTED%5D",
    );
  });

  it("redacts malformed presigned URL fragments without URL parsing", () => {
    const result = redact(
      "not a url AWSAccessKeyId=AKIA_FRAGMENT&Signature=raw-signature X-Amz-Credential=AKIA_SCOPE X-Amz-Security-Token=session-fragment",
    );

    expect(result).not.toContain("AKIA_FRAGMENT");
    expect(result).not.toContain("raw-signature");
    expect(result).not.toContain("AKIA_SCOPE");
    expect(result).not.toContain("session-fragment");
    expect(result).toContain("AWSAccessKeyId=[REDACTED]");
    expect(result).toContain("Signature=[REDACTED]");
  });

  it("redacts structured presign diagnostic fields", () => {
    const result = redact({
      "X-Amz-Signature": "structured-signature",
      "X-Amz-Credential": "structured-credential",
      "X-Amz-Security-Token": "structured-token",
      AWSAccessKeyId: "structured-access-key",
      Signature: "structured-legacy-signature",
      safe: "visible",
    });

    expect(result).not.toMatch(
      /structured-signature|structured-credential|structured-token|structured-access-key|structured-legacy-signature/u,
    );
    expect(result).toContain("visible");
  });

  it("keeps Error diagnostics useful while redacting secrets", () => {
    const result = redact(new Error("No stored credentials: aws_secret_access_key = local-secret"));

    expect(result).toContain("No stored credentials");
    expect(result).not.toContain("local-secret");
  });

  it("redacts fallback diagnostic shapes that cannot use structured URL or JSON parsing", () => {
    const error = new Error("fallback message: sessionToken = token-secret");
    error.stack = undefined;
    const circular = {
      toString: () => "token = circular-secret",
    } as Record<string, unknown>;
    circular.self = circular;

    expect(redactUrl("not a url X-Amz-Security-Token=token-secret")).not.toContain("token-secret");
    expect(
      redactUrl(
        "http://AKIA_BAD:RAW_PASSWORD@bad host/path?secret=RAW_QUERY&password=RAW_PASSWORD_QUERY",
      ),
    ).not.toMatch(/AKIA_BAD|RAW_PASSWORD|RAW_QUERY|RAW_PASSWORD_QUERY/u);
    expect(redact(error)).toContain("fallback message");
    expect(redact(error)).not.toContain("token-secret");
    expect(redact(circular)).not.toContain("circular-secret");
  });
});
