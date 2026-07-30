import { vi } from "vitest";
import type { BuckyApi } from "../../../preload/api.js";
import type { ConnectionId } from "../../../shared/types.js";
import type { AppTestApiContext } from "./appTestApiContext.js";

export function makeConfigApiMocks(
  context: AppTestApiContext,
): Pick<
  BuckyApi,
  | "snapshot"
  | "providers"
  | "capabilities"
  | "createConnection"
  | "updateConnection"
  | "removeConnection"
  | "importCandidates"
  | "importConnection"
  | "testConnection"
  | "listBuckets"
  | "deleteBucket"
  | "rememberBucketRegion"
> {
  return {
    snapshot: vi.fn<BuckyApi["snapshot"]>(async () => context.currentSnapshot()),
    providers: vi.fn<BuckyApi["providers"]>(async () => []),
    capabilities: vi.fn<BuckyApi["capabilities"]>(async () => context.snapshot.capabilities),
    createConnection: vi.fn<BuckyApi["createConnection"]>(async (input) => {
      const createdAt = "2026-06-06T00:00:00.000Z";
      context.snapshot.config = {
        ...context.snapshot.config,
        connections: [
          ...context.snapshot.config.connections,
          {
            id: `conn_created_${context.snapshot.config.connections.length + 1}` as ConnectionId,
            displayName: input.displayName,
            provider: input.provider,
            endpoint: input.endpoint,
            region: input.region,
            addressing: input.addressing,
            maskedAccessKeyId: maskAccessKeyForTest(input.secret.accessKeyId),
            customCaBundlePath: input.customCaBundlePath,
            skipTlsVerify: input.skipTlsVerify,
            acceptedHttpWarning: input.acceptedHttpWarning,
            acceptedTlsWarning: input.acceptedTlsWarning,
            pinnedBuckets: input.pinnedBuckets,
            bucketRegions: {},
            status: "unverified",
            secretStorage: "keyring",
            createdAt,
            updatedAt: createdAt,
          },
        ],
      };
      return context.currentSnapshot();
    }),
    updateConnection: vi.fn<BuckyApi["updateConnection"]>(async (input) => {
      context.snapshot.config = {
        ...context.snapshot.config,
        connections: context.snapshot.config.connections.map((connection) =>
          connection.id === input.id ? { ...connection, ...input } : connection,
        ),
      };
      return context.currentSnapshot();
    }),
    removeConnection: vi.fn<BuckyApi["removeConnection"]>(async (id) => {
      context.snapshot.config = {
        ...context.snapshot.config,
        connections: context.snapshot.config.connections.filter(
          (connection) => connection.id !== id,
        ),
      };
      return context.currentSnapshot();
    }),
    importCandidates: vi.fn<BuckyApi["importCandidates"]>(async () => []),
    importConnection: vi.fn<BuckyApi["importConnection"]>(async () => context.currentSnapshot()),
    testConnection: vi.fn<BuckyApi["testConnection"]>(async (id) => {
      const result = {
        ok: true,
        checkedAt: "2026-06-06T00:00:00.000Z",
        message: "Connected. 1 bucket(s) visible or pinned.",
      };
      context.snapshot.config = {
        ...context.snapshot.config,
        connections: context.snapshot.config.connections.map((connection) =>
          connection.id === id
            ? {
                ...connection,
                status: "verified",
                lastValidation: result,
              }
            : connection,
        ),
      };
      return result;
    }),
    listBuckets: vi.fn<BuckyApi["listBuckets"]>(async () => [
      {
        name: "example-backups",
        status: "verified",
        manuallyPinned: false,
      },
    ]),
    deleteBucket: vi.fn<BuckyApi["deleteBucket"]>(async () => undefined),
    rememberBucketRegion: vi.fn<BuckyApi["rememberBucketRegion"]>(
      async (rememberedConnectionId, bucket, region) => {
        context.snapshot.config = {
          ...context.snapshot.config,
          connections: context.snapshot.config.connections.map((connection) =>
            connection.id === rememberedConnectionId
              ? {
                  ...connection,
                  bucketRegions: {
                    ...connection.bucketRegions,
                    [bucket]: region,
                  },
                }
              : connection,
          ),
        };
        return context.currentSnapshot();
      },
    ),
  };
}

function maskAccessKeyForTest(accessKeyId: string): string {
  return accessKeyId.length <= 8
    ? "*".repeat(accessKeyId.length)
    : `${accessKeyId.slice(0, 4)}...${accessKeyId.slice(-4)}`;
}
