import { vi } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../shared/types.js";
import type { S3BucketOperationsHost } from "./s3BucketOperations.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";

export const connectionId = "conn" as ConnectionId;

export function makeHost(input: {
  pinnedBuckets?: string[];
  send(command: unknown): Promise<unknown>;
}): S3BucketOperationsHost & {
  readonly calls: unknown[];
  addDiagnostic: ReturnType<typeof vi.fn<S3BucketOperationsHost["addDiagnostic"]>>;
} {
  const calls: unknown[] = [];
  const send = vi.fn<(command: unknown) => Promise<unknown>>(async (command) => {
    calls.push(command);
    return input.send(command);
  });
  const connection = makeConnection(input.pinnedBuckets ?? []);
  return {
    calls,
    bundle: vi.fn<S3BucketOperationsHost["bundle"]>(
      async () =>
        ({
          client: { send } as unknown as S3ClientBundle["client"],
          connection,
          secret: {} as S3ClientBundle["secret"],
        }) as S3ClientBundle,
    ),
    runSdk: async (_connectionId, fn) => fn(),
    addDiagnostic: vi.fn<S3BucketOperationsHost["addDiagnostic"]>(),
  };
}

export function commandNames(host: { calls: unknown[] }): string[] {
  return host.calls.map((call) => (call as { constructor: { name: string } }).constructor.name);
}

export function providerError(name: string, message: string, status: number): Error {
  return Object.assign(new Error(message), {
    name,
    $metadata: {
      httpStatusCode: status,
      requestId: "request-1",
      attempts: 1,
    },
  });
}

function makeConnection(pinnedBuckets: string[]): ConnectionMetadata {
  return {
    id: connectionId,
    displayName: "Object storage",
    provider: "custom",
    endpoint: "https://s3.example.test",
    region: "us-east-1",
    addressing: "path",
    maskedAccessKeyId: "AKIA",
    skipTlsVerify: false,
    acceptedHttpWarning: false,
    acceptedTlsWarning: false,
    pinnedBuckets,
    bucketRegions: {},
    status: "unverified",
    secretStorage: "keyring",
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
  };
}
