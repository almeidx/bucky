import { vi } from "vitest";
import type { ConnectionId, ConnectionMetadata, SecretPayload } from "../../shared/types.js";
import type { ConfigStore } from "../config/configStore.js";

export const connectionId = "conn_secret" as ConnectionId;

export function makeConfigStore(): ConfigStore {
  return {
    patchConnection: vi.fn<ConfigStore["patchConnection"]>(async () => undefined),
  } as unknown as ConfigStore;
}

export function makeConnection(): ConnectionMetadata {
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
    secretStorage: "plaintext",
    createdAt: "2026-06-06T00:00:00.000Z",
    updatedAt: "2026-06-06T00:00:00.000Z",
  };
}

export function makeSecret(): SecretPayload {
  return {
    accessKeyId: "minioadmin",
    secretAccessKey: "minioadmin",
  };
}
