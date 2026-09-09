/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { Mock } from "vitest";
import type { ConfigStore } from "../config/configStore.js";
import type { Logger } from "../logging/logger.js";
import type { SecretStore } from "../security/secretStore.js";
import type { S3Adapter, S3AdapterOptions } from "./s3Adapter.js";
import type { ConnectionId, ConnectionMetadata, SecretPayload } from "../../shared/types.js";

export {
  awsMock,
  httpHandlerMock,
  previewCodecMock,
  proxyAgentMock,
  resetS3AdapterTestHarnessMocks,
} from "./s3AdapterTestHarnessMocks.js";

type MockFn<T extends (...args: any[]) => any> = Mock<T>;

export async function createAdapter(
  secretPatch: Partial<SecretPayload> = {},
  connectionPatch: Partial<ConnectionMetadata> = {},
  loadSecret?: (connection: ConnectionMetadata) => Promise<SecretPayload>,
  options?: S3AdapterOptions,
): Promise<
  S3Adapter & {
    configStoreMock: {
      findConnection: MockFn<(id: ConnectionId) => ConnectionMetadata>;
      patchConnection: MockFn<(...args: unknown[]) => unknown>;
      patchConnectionValidation: MockFn<ConfigStore["patchConnectionValidation"]>;
    };
    loggerMock: Logger;
    secretStoreMock: SecretStore;
  }
> {
  const { S3Adapter } = await import("./s3Adapter.js");
  const connection: ConnectionMetadata = {
    id: "conn" as ConnectionId,
    displayName: "Test",
    provider: "minio",
    endpoint: "http://127.0.0.1:9000",
    region: "us-east-1",
    addressing: "path",
    maskedAccessKeyId: "AKIA...TEST",
    skipTlsVerify: false,
    acceptedHttpWarning: true,
    acceptedTlsWarning: false,
    pinnedBuckets: ["bucket"],
    bucketRegions: {},
    status: "verified",
    secretStorage: "plaintext",
    createdAt: "2026-06-06T00:00:00.000Z",
    updatedAt: "2026-06-06T00:00:00.000Z",
    ...connectionPatch,
  };
  const configStore = {
    findConnection: vi.fn(() => connection),
    patchConnection: vi.fn(),
    patchConnectionValidation: vi.fn<ConfigStore["patchConnectionValidation"]>(),
  };
  const secretStore = {
    loadSecret: vi.fn(
      loadSecret ??
        (async () => ({
          accessKeyId: "AKIA_TEST",
          secretAccessKey: "secret",
          ...secretPatch,
        })),
    ),
  } as unknown as SecretStore;
  const logger = {
    addDiagnostic: vi.fn(),
    warn: vi.fn(),
  } as unknown as Logger;
  return Object.assign(
    new S3Adapter(configStore as unknown as ConfigStore, secretStore, logger, options),
    {
      configStoreMock: configStore,
      secretStoreMock: secretStore,
      loggerMock: logger,
    },
  );
}
