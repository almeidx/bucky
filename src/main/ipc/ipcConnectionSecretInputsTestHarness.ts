/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";

export function makeConnectionSecretInputHarness(): ConnectionSecretInputHarness {
  const connection = {
    id: "conn" as ConnectionId,
    displayName: "Object storage",
    provider: "custom",
    endpoint: "https://objects.example.test",
    region: "us-east-1",
    addressing: "path",
    maskedAccessKeyId: "AKIA",
    skipTlsVerify: false,
    acceptedHttpWarning: false,
    pinnedBuckets: [],
    bucketRegions: {},
    status: "unverified",
    secretStorage: "plaintext",
    createdAt: "2026-06-06T00:00:00.000Z",
    updatedAt: "2026-06-06T00:00:00.000Z",
  };
  const configStore = {
    snapshot: {
      schemaVersion: 1,
      connections: [connection],
      rowSoftCeiling: 250_000,
      alwaysAskDownloadDirectory: false,
      verboseLogging: false,
    },
    findConnection: vi.fn(() => connection),
    upsertConnection: vi.fn(async () => connection),
  };
  const secretStore = { saveSecret: vi.fn(async () => undefined) };
  const context = {
    configStore,
    stateStore: {
      snapshot: {
        schemaVersion: 1,
        tabs: [],
        layout: {
          inspectorOpen: true,
          transferDrawerOpen: true,
          diagnosticsOpen: false,
        },
        recentReports: [],
      },
    },
    secretStore,
    s3: { invalidateClientCache: vi.fn() },
    queue: { transfers: [] },
    logger: { diagnostics: [] },
    capabilities: vi.fn(async () => ({
      keyringAvailable: true,
      importAwsReadable: true,
      importRcloneReadable: true,
      desktopIntegration: "electron-shell",
      warnings: [],
    })),
    broadcast: vi.fn(async () => undefined),
  } as unknown as IpcContext;

  return {
    blankExpirySecret: {
      accessKeyId: " AKIA_BLANK ",
      secretAccessKey: " blank-secret ",
      sessionToken: " blank-token ",
      sessionExpiresAt: " ",
    },
    configStore,
    connection,
    context,
    malformedExpirySecret: {
      accessKeyId: " AKIA_BAD_EXPIRY ",
      secretAccessKey: " malformed-secret ",
      sessionToken: " malformed-token ",
      sessionExpiresAt: "not-a-date",
    },
    normalizedBlankExpirySecret: {
      accessKeyId: "AKIA_BLANK",
      secretAccessKey: "blank-secret",
      sessionToken: "blank-token",
    },
    normalizedMalformedExpirySecret: {
      accessKeyId: "AKIA_BAD_EXPIRY",
      secretAccessKey: "malformed-secret",
      sessionToken: "malformed-token",
    },
    normalizedSecret: {
      accessKeyId: "AKIA",
      secretAccessKey: "secret",
      sessionToken: "token",
      sessionExpiresAt: "2026-06-08T12:00:00.000Z",
    },
    rawSecret: {
      accessKeyId: " AKIA ",
      secretAccessKey: " secret ",
      sessionToken: " token ",
      sessionExpiresAt: " 2026-06-08T12:00:00+00:00 ",
    },
    secretStore,
  };
}

export interface ConnectionSecretInputHarness {
  blankExpirySecret: ConnectionSecretInputPayload;
  configStore: {
    findConnection: ReturnType<typeof vi.fn>;
    upsertConnection: ReturnType<typeof vi.fn>;
  };
  connection: { id: ConnectionId };
  context: IpcContext;
  malformedExpirySecret: ConnectionSecretInputPayload;
  normalizedBlankExpirySecret: NormalizedConnectionSecretInputPayload;
  normalizedMalformedExpirySecret: NormalizedConnectionSecretInputPayload;
  normalizedSecret: NormalizedConnectionSecretInputPayload;
  rawSecret: ConnectionSecretInputPayload;
  secretStore: {
    saveSecret: ReturnType<typeof vi.fn>;
  };
}

interface ConnectionSecretInputPayload {
  accessKeyId: string;
  secretAccessKey: string;
  sessionExpiresAt: string;
  sessionToken: string;
}

interface NormalizedConnectionSecretInputPayload {
  accessKeyId: string;
  secretAccessKey: string;
  sessionExpiresAt?: string;
  sessionToken: string;
}
