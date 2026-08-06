import { describe, expect, it } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../../../shared/types.js";
import { buildStatusWarningModel } from "./statusWarningModel.js";

const connectionId = "connection-1" as ConnectionId;

describe("statusWarningModel", () => {
  it("keeps runtime capability warnings while filtering setup-only messages", () => {
    expect(
      buildStatusWarningModel({
        capabilityWarnings: [
          "Desktop integration fallback active.",
          "AWS CLI import files are unreadable or absent.",
          "Secure credential storage is unavailable; explicit consent is required before plaintext credential storage.",
          "rclone import file is unreadable or absent.",
        ],
        dismissedWarningKeys: new Set(),
      }),
    ).toEqual([
      {
        key: "capability:Desktop integration fallback active.",
        message: "Desktop integration fallback active.",
      },
    ]);
  });

  it("builds TLS and HTTP credential warnings for the active connection", () => {
    expect(
      buildStatusWarningModel({
        activeConnection: connection({
          acceptedHttpWarning: false,
          endpoint: "http://127.0.0.1:9000",
          secretStorage: "plaintext",
          skipTlsVerify: true,
        }),
        capabilityWarnings: [],
        dismissedWarningKeys: new Set(),
      }),
    ).toEqual([
      {
        key: "connection:connection-1:tls",
        message: "TLS verification is disabled for this connection.",
      },
      {
        key: "connection:connection-1:http",
        message: "This endpoint sends credentials over unencrypted HTTP.",
      },
    ]);
  });

  it("omits HTTP warnings once accepted or when no stored credential material exists", () => {
    expect(
      buildStatusWarningModel({
        activeConnection: connection({
          acceptedHttpWarning: true,
          endpoint: "http://127.0.0.1:9000",
          secretStorage: "plaintext",
        }),
        capabilityWarnings: [],
        dismissedWarningKeys: new Set(),
      }),
    ).toEqual([]);
    expect(
      buildStatusWarningModel({
        activeConnection: connection({
          acceptedHttpWarning: false,
          endpoint: "http://127.0.0.1:9000",
          maskedAccessKeyId: "",
          secretStorage: "keyring",
        }),
        capabilityWarnings: [],
        dismissedWarningKeys: new Set(),
      }),
    ).toEqual([]);
  });

  it("filters dismissed warnings by stable warning key", () => {
    expect(
      buildStatusWarningModel({
        activeConnection: connection({ skipTlsVerify: true }),
        capabilityWarnings: ["Desktop integration fallback active."],
        dismissedWarningKeys: new Set([
          "capability:Desktop integration fallback active.",
          "connection:connection-1:tls",
        ]),
      }),
    ).toEqual([]);
  });
});

function connection(patch: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
  return {
    acceptedHttpWarning: false,
    acceptedTlsWarning: false,
    addressing: "virtual",
    bucketRegions: {},
    createdAt: "2026-06-21T00:00:00.000Z",
    displayName: "AWS",
    endpoint: "https://s3.amazonaws.com",
    id: connectionId,
    maskedAccessKeyId: "AKIA...TEST",
    pinnedBuckets: [],
    provider: "aws-s3",
    region: "us-east-1",
    secretStorage: "keyring",
    skipTlsVerify: false,
    status: "verified",
    updatedAt: "2026-06-21T00:00:00.000Z",
    ...patch,
  };
}
