import { beforeEach, describe, expect, it } from "vitest";
import { connectionConcurrency } from "../../shared/model.js";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter connection SDK limiter", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("bounds direct SDK sends per connection", async () => {
    const adapter = await createAdapter();
    const gate = deferred();
    let active = 0;
    let maxActive = 0;
    let started = 0;
    awsMock.send.mockImplementation(async () => {
      started += 1;
      active += 1;
      maxActive = Math.max(maxActive, active);
      await gate.promise;
      active -= 1;
      return { Contents: [], IsTruncated: false };
    });
    const calls = Array.from({ length: connectionConcurrency() + 1 }, (_item, index) =>
      adapter.listPrefix({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: `prefix-${index}/`,
      }),
    );

    try {
      await waitForCondition(() => started === connectionConcurrency());
      expect(started).toBe(connectionConcurrency());
      expect(maxActive).toBe(connectionConcurrency());
    } finally {
      gate.resolve();
      await Promise.allSettled(calls);
    }

    expect(started).toBe(connectionConcurrency() + 1);
    expect(maxActive).toBe(connectionConcurrency());
  });

  it("keeps direct SDK pools isolated per connection", async () => {
    const adapter = await createAdapter();
    const primaryGate = deferred();
    const secondaryConnectionId = "conn-secondary" as ConnectionId;
    let activePrimary = 0;
    let secondaryStarted = false;
    awsMock.send.mockImplementation(async (command: { input?: { Prefix?: string } }) => {
      if (command.input?.Prefix?.startsWith("primary-")) {
        activePrimary += 1;
        await primaryGate.promise;
        activePrimary -= 1;
        return { Contents: [], IsTruncated: false };
      }
      if (command.input?.Prefix === "secondary/") {
        secondaryStarted = true;
      }
      return { Contents: [], IsTruncated: false };
    });
    const primaryCalls = Array.from({ length: connectionConcurrency() }, (_item, index) =>
      adapter.listPrefix({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: `primary-${index}/`,
      }),
    );

    try {
      await waitForCondition(() => activePrimary === connectionConcurrency());
      const secondaryCall = adapter.listPrefix({
        connectionId: secondaryConnectionId,
        bucket: "bucket",
        prefix: "secondary/",
      });
      await waitForCondition(() => secondaryStarted);
      await secondaryCall;
    } finally {
      primaryGate.resolve();
      await Promise.allSettled(primaryCalls);
    }

    expect(secondaryStarted).toBe(true);
  });
});

async function waitForCondition(fn: () => boolean): Promise<void> {
  const started = Date.now();
  while (!fn()) {
    if (Date.now() - started > 1000) {
      throw new Error("Timed out waiting for condition.");
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

function deferred(): { promise: Promise<void>; resolve(): void } {
  let resolve!: () => void;
  const promise = new Promise<void>((innerResolve) => {
    resolve = innerResolve;
  });
  return { promise, resolve };
}
