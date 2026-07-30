import { describe, expect, it } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../../../shared/types.js";
import {
  connectionFormDefaultValues,
  initialConnectionFormEditedFields,
  providerTemplateFieldUpdates,
} from "./connectionFormInitialState.js";

describe("connectionFormInitialState", () => {
  it("builds default values for new custom connections", () => {
    expect(connectionFormDefaultValues()).toEqual({
      displayName: "",
      provider: "custom",
      endpoint: "",
      region: "us-east-1",
      addressing: "path",
      accessKeyId: "",
      secretAccessKey: "",
      sessionToken: "",
      sessionExpiresAt: "",
      customCaBundlePath: "",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      acceptedTlsWarning: false,
      acceptPlaintextStorage: false,
      pinnedBuckets: "",
    });
    expect(initialConnectionFormEditedFields()).toEqual({
      addressing: false,
      endpoint: false,
      region: false,
    });
  });

  it("builds default values from existing connection metadata", () => {
    expect(connectionFormDefaultValues(connectionMetadata())).toEqual({
      displayName: "Production",
      provider: "aws-s3",
      endpoint: "https://s3.us-east-1.amazonaws.com",
      region: "us-east-1",
      addressing: "virtual",
      accessKeyId: "",
      secretAccessKey: "",
      sessionToken: "",
      sessionExpiresAt: "",
      customCaBundlePath: "/etc/ssl/aws-ca.pem",
      skipTlsVerify: true,
      acceptedHttpWarning: true,
      acceptedTlsWarning: true,
      acceptPlaintextStorage: false,
      pinnedBuckets: "logs\nreports",
    });
    expect(initialConnectionFormEditedFields(connectionMetadata())).toEqual({
      addressing: true,
      endpoint: true,
      region: true,
    });
  });

  it("returns provider template updates for fields that have not been edited", () => {
    expect(
      providerTemplateFieldUpdates("cloudflare-r2", {
        addressing: false,
        endpoint: false,
        region: false,
      }),
    ).toEqual({
      endpoint: "https://<account-id>.r2.cloudflarestorage.com",
      region: "auto",
      addressing: "path",
    });
    expect(
      providerTemplateFieldUpdates("minio", {
        addressing: true,
        endpoint: false,
        region: true,
      }),
    ).toEqual({
      endpoint: "https://minio.example.local",
    });
    expect(
      providerTemplateFieldUpdates("wasabi", {
        addressing: true,
        endpoint: true,
        region: true,
      }),
    ).toEqual({});
  });
});

function connectionMetadata(overrides: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
  return {
    id: "connection-1" as ConnectionId,
    displayName: "Production",
    provider: "aws-s3",
    endpoint: "https://s3.us-east-1.amazonaws.com",
    region: "us-east-1",
    addressing: "virtual",
    maskedAccessKeyId: "AKIA...TEST",
    secretStorage: "keyring",
    customCaBundlePath: "/etc/ssl/aws-ca.pem",
    bucketRegions: {},
    skipTlsVerify: true,
    acceptedHttpWarning: true,
    acceptedTlsWarning: true,
    pinnedBuckets: ["logs", "reports"],
    status: "verified",
    createdAt: "2026-06-21T12:00:00.000Z",
    updatedAt: "2026-06-21T12:00:00.000Z",
    ...overrides,
  };
}
