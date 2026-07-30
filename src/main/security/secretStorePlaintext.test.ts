import { describe, expect, it } from "vitest";
import type { ConnectionId, ConnectionMetadata, SecretPayload } from "../../shared/types.js";
import {
  normalizePlaintextSecret,
  parseKeyringSecret,
  writePlaintextSecret,
} from "./secretStorePlaintext.js";

const connectionId = "conn_secret" as ConnectionId;

describe("secretStorePlaintext", () => {
  it("writes accepted plaintext secrets onto a connection", () => {
    const connection = makeConnection();
    const secret = makeSecret();

    writePlaintextSecret(connection, secret);

    expect(connection.secretStorage).toBe("plaintext");
    expect(connection.plaintextSecret).toEqual({
      ...secret,
      disclosureAcceptedAt: expect.any(String),
    });
  });

  it("parses normalized keyring secrets", () => {
    expect(
      parseKeyringSecret(
        JSON.stringify({
          accessKeyId: " minioadmin ",
          secretAccessKey: " minioadmin ",
          sessionToken: " token ",
          sessionExpiresAt: " 2026-06-07T00:00:00.000Z ",
        }),
      ),
    ).toEqual({
      accessKeyId: "minioadmin",
      secretAccessKey: "minioadmin",
      sessionToken: "token",
      sessionExpiresAt: "2026-06-07T00:00:00.000Z",
    });
  });

  it("rejects malformed keyring and undisclosed plaintext secrets", () => {
    expect(parseKeyringSecret("{not-json")).toBeUndefined();
    expect(parseKeyringSecret(JSON.stringify({ accessKeyId: "missing-secret" }))).toBeUndefined();
    expect(
      normalizePlaintextSecret({
        ...makeSecret(),
        disclosureAcceptedAt: "not-a-date",
      }),
    ).toBeUndefined();
  });

  it("loads normalized disclosed plaintext secrets without returning disclosure metadata", () => {
    expect(
      normalizePlaintextSecret({
        accessKeyId: " minioadmin ",
        secretAccessKey: " minioadmin ",
        sessionToken: " token ",
        sessionExpiresAt: "not-a-date",
        disclosureAcceptedAt: " 2026-06-06T00:00:00.000Z ",
      }),
    ).toEqual({
      accessKeyId: "minioadmin",
      secretAccessKey: "minioadmin",
      sessionToken: "token",
    });
  });
});

function makeConnection(): ConnectionMetadata {
  return {
    id: connectionId,
    displayName: "Local",
    provider: "minio",
    endpoint: "http://127.0.0.1:9000",
    region: "us-east-1",
    addressing: "path",
    maskedAccessKeyId: "mini...dmin",
    skipTlsVerify: false,
    acceptedHttpWarning: true,
    acceptedTlsWarning: false,
    pinnedBuckets: ["bucket"],
    bucketRegions: {},
    status: "unverified",
    secretStorage: "keyring",
    createdAt: "2026-06-06T00:00:00.000Z",
    updatedAt: "2026-06-06T00:00:00.000Z",
  };
}

function makeSecret(): SecretPayload {
  return {
    accessKeyId: "minioadmin",
    secretAccessKey: "minioadmin",
  };
}
