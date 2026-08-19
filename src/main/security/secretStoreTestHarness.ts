/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { SafeStorage } from "electron";
import type { ConnectionId, ConnectionMetadata, SecretPayload } from "../../shared/types.js";
import type { ConfigStore } from "../config/configStore.js";

export const connectionId = "conn_secret" as ConnectionId;

export function makeConfigStore(current?: ConnectionMetadata): ConfigStore {
  return {
    findConnection: vi.fn<ConfigStore["findConnection"]>((id) =>
      current?.id === id ? structuredClone(current) : undefined,
    ),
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
    secretStorage: "safe-storage",
    createdAt: "2026-06-06T00:00:00.000Z",
    updatedAt: "2026-06-06T00:00:00.000Z",
  };
}

export function makeSafeStorage(overrides: Partial<SafeStorage> = {}): SafeStorage {
  return {
    isAsyncEncryptionAvailable: vi.fn(async () => true),
    getSelectedStorageBackend: vi.fn(() => "gnome_libsecret"),
    encryptStringAsync: vi.fn(async (value: string) => Buffer.from(`encrypted:${value}`)),
    decryptStringAsync: vi.fn(async () => ({
      result: JSON.stringify(makeSecret()),
      shouldReEncrypt: false,
    })),
    ...overrides,
  } as unknown as SafeStorage;
}

export function storedCiphertext(
  value = "encrypted-secret",
): ConnectionMetadata["safeStorageSecret"] {
  return { version: 1, ciphertext: Buffer.from(value).toString("base64") };
}

export function makeSecret(): SecretPayload {
  return {
    accessKeyId: "minioadmin",
    secretAccessKey: "minioadmin",
  };
}

export function legacyKeytar(
  password: string | null = JSON.stringify(makeSecret()),
  order?: string[],
) {
  return {
    getPassword: vi.fn(async () => {
      order?.push("read-keytar");
      return password;
    }),
    deletePassword: vi.fn(async () => {
      order?.push("delete-keytar");
      return true;
    }),
  };
}
