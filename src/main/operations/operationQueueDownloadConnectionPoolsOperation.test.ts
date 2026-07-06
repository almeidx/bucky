/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { connectionConcurrency } from "../../shared/model.js";
import type { ConnectionId } from "../../shared/types.js";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  connectionId,
  deferred,
  makeAdapter,
  makeLogger,
  waitForCondition,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";

describe("operationQueue download connection pools", () => {
  it("keeps download pools isolated per connection", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-connection-pool-"));
    const primaryConnectionId = connectionId;
    const secondaryConnectionId = "conn-secondary" as ConnectionId;
    const primaryGate = deferred();
    let activePrimaryGets = 0;
    let primaryGateReleased = false;
    let secondaryGetStarted = false;
    const sendForConnection = (id: ConnectionId) =>
      vi.fn(async (command: { constructor: { name: string } }) => {
        if (command.constructor.name !== "GetObjectCommand") {
          return { ContentLength: 5 };
        }
        if (id === primaryConnectionId) {
          activePrimaryGets += 1;
          await primaryGate.promise;
        } else {
          secondaryGetStarted = true;
        }
        return { Body: Readable.from(["hello"]) };
      });
    const adapter = makeAdapter({
      bundle: vi.fn(async (id: ConnectionId) => ({
        client: { send: sendForConnection(id) },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const primaryKeys = Array.from(
      { length: connectionConcurrency() },
      (_item, index) => `primary-${index}.txt`,
    );
    try {
      const primaryReport = await queue.startDownload({
        connectionId: primaryConnectionId,
        bucket: "bucket",
        keys: primaryKeys,
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });
      await waitForCondition(() => activePrimaryGets === connectionConcurrency());

      const secondaryReport = await queue.startDownload({
        connectionId: secondaryConnectionId,
        bucket: "bucket",
        keys: ["secondary.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForCondition(() => secondaryGetStarted);
      expect(primaryGateReleased).toBe(false);
      await waitForReport(queue, secondaryReport.id);
      expect(queue.reports.find((report) => report.id === secondaryReport.id)?.status).toBe(
        "succeeded",
      );

      primaryGateReleased = true;
      primaryGate.resolve();
      await waitForReport(queue, primaryReport.id);
    } finally {
      primaryGateReleased = true;
      primaryGate.resolve();
      await rm(root, { recursive: true, force: true });
    }
  });
});
