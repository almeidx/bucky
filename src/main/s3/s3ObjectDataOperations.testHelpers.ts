import { vi } from "vitest";
import type { ConnectionId, ConnectionMetadata, SecretPayload } from "../../shared/types.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";
import type { S3ObjectDataHost } from "./s3ObjectDataOperations.js";

export interface ObjectDataHarness {
  host: S3ObjectDataHost;
  bundle: ReturnType<typeof vi.fn>;
  runSdk: ReturnType<typeof vi.fn>;
  send: ReturnType<typeof vi.fn>;
}

export function createObjectDataHarness(): ObjectDataHarness {
  const send = vi.fn<(command: unknown, options?: unknown) => Promise<unknown>>();
  const client = { send } as unknown as S3ClientBundle["client"];
  const bundle = vi.fn<(connectionId: ConnectionId, bucket?: string) => Promise<S3ClientBundle>>(
    async (_connectionId, _bucket) => ({
      client,
      connection: {} as ConnectionMetadata,
      secret: {} as SecretPayload,
    }),
  );
  const runSdk = vi.fn<
    (connectionId: ConnectionId, fn: () => Promise<unknown>) => Promise<unknown>
  >(async (_connectionId, fn) => fn());
  const host: S3ObjectDataHost = {
    bundle: async (connectionId, bucket) => bundle(connectionId, bucket),
    runSdk: async <T>(connectionId: ConnectionId, fn: () => Promise<T>) =>
      runSdk(connectionId, fn) as Promise<T>,
  };
  return {
    host,
    bundle,
    runSdk,
    send,
  };
}

export async function collectRecursive<T>(items: AsyncIterable<T>): Promise<T[]> {
  const collected: T[] = [];
  for await (const item of items) {
    collected.push(item);
  }
  return collected;
}

export function commandName(harness: ObjectDataHarness, callIndex = 0): string | undefined {
  return commandAt(harness, callIndex)?.constructor.name;
}

export function commandInput(harness: ObjectDataHarness, callIndex = 0): unknown {
  return commandAt(harness, callIndex)?.input;
}

export function commandOptions(harness: ObjectDataHarness, callIndex = 0): unknown {
  return harness.send.mock.calls[callIndex]?.[1];
}

function commandAt(harness: ObjectDataHarness, callIndex: number): SentCommand | undefined {
  return harness.send.mock.calls[callIndex]?.[0] as SentCommand | undefined;
}

interface SentCommand {
  constructor: {
    name: string;
  };
  input: unknown;
}
