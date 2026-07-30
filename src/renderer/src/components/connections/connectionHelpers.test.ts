import { describe, expect, it } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../../../shared/types.js";
import {
  connectionHasStoredSecret,
  isHttpEndpoint,
  providerDisplayName,
  redactedEndpointPreview,
} from "./connectionHelpers.js";

describe("connectionHelpers", () => {
  it("formats provider display names", () => {
    expect(providerDisplayName("aws-s3")).toBe("AWS S3");
  });

  it("detects HTTP endpoints after trimming and case normalization", () => {
    expect(isHttpEndpoint(" HTTP://127.0.0.1:9000 ")).toBe(true);
    expect(isHttpEndpoint("https://127.0.0.1:9000")).toBe(false);
    expect(isHttpEndpoint(undefined)).toBe(false);
  });

  it("redacts parsed HTTP endpoint userinfo and sensitive query values", () => {
    expect(
      redactedEndpointPreview(
        "HTTP://AKIA_IMPORT:RAW_IMPORT_SECRET@127.0.0.1:9000/private?X-Amz-Signature=RAW_IMPORT_SIGNATURE&safe=1",
      ),
    ).toBe("http://[REDACTED]:[REDACTED]@127.0.0.1:9000/private?X-Amz-Signature=[REDACTED]&safe=1");
    expect(
      redactedEndpointPreview(
        "http://127.0.0.1:9000/private?X-Amz-Credential=RAW_CREDENTIAL&accessKey=RAW_ACCESS&session_token=RAW_TOKEN&Authorization=RAW_AUTH&safe=visible",
      ),
    ).toBe(
      "http://127.0.0.1:9000/private?X-Amz-Credential=[REDACTED]&accessKey=[REDACTED]&session_token=[REDACTED]&Authorization=[REDACTED]&safe=visible",
    );
  });

  it("redacts malformed HTTP endpoint userinfo and sensitive query values", () => {
    expect(
      redactedEndpointPreview(
        "http://AKIA_BAD:RAW_BAD_SECRET@bad host/path?access_key_id=AKIA_RAW&secret=RAW_QUERY_SECRET",
      ),
    ).toBe("http://[REDACTED]@bad host/path?access_key_id=[REDACTED]&secret=[REDACTED]");
  });

  it("redacts username-only HTTP endpoint userinfo", () => {
    expect(redactedEndpointPreview("http://AKIA_USERNAME@127.0.0.1:9000/private?safe=1")).toBe(
      "http://[REDACTED]@127.0.0.1:9000/private?safe=1",
    );
  });

  it("keeps empty endpoint previews blank", () => {
    expect(redactedEndpointPreview("   ")).toBe("");
    expect(redactedEndpointPreview(undefined)).toBe("");
  });

  it("detects stored secrets from masked keys and plaintext secret storage", () => {
    const storedKeyConnection = connection({
      displayName: "Stored key",
      maskedAccessKeyId: "AKIA...TEST",
    });
    const plaintextConnection = connection({
      displayName: "Plaintext",
      maskedAccessKeyId: "",
      secretStorage: "plaintext",
    });

    expect(connectionHasStoredSecret(storedKeyConnection)).toBe(true);
    expect(connectionHasStoredSecret(plaintextConnection)).toBe(true);
    expect(connectionHasStoredSecret(undefined)).toBe(false);
  });
});

function connection(overrides: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
  return {
    id: "connection-1" as ConnectionId,
    displayName: "Connection",
    provider: "aws-s3",
    endpoint: "",
    region: "us-east-1",
    addressing: "virtual",
    maskedAccessKeyId: "",
    skipTlsVerify: false,
    acceptedHttpWarning: false,
    acceptedTlsWarning: false,
    pinnedBuckets: [],
    bucketRegions: {},
    status: "verified",
    secretStorage: "keyring",
    createdAt: "2026-06-29T00:00:00.000Z",
    updatedAt: "2026-06-29T00:00:00.000Z",
    ...overrides,
  };
}
