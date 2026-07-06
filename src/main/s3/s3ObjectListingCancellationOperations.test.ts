import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { listObjectsRecursiveOperation } from "./s3ObjectDataOperations.js";
import {
  collectRecursive,
  commandOptions,
  createObjectDataHarness,
  type ObjectDataHarness,
} from "./s3ObjectDataOperations.testHelpers.js";

describe("S3 object recursive listing cancellation operation", () => {
  let harness: ObjectDataHarness;

  beforeEach(() => {
    harness = createObjectDataHarness();
  });

  it("passes abort signals through recursive listing SDK calls", async () => {
    const controller = new AbortController();
    harness.send.mockResolvedValueOnce({
      Contents: [{ Key: "logs/a.txt", Size: 1 }],
    });

    const objects = await collectRecursive(
      listObjectsRecursiveOperation(harness.host, "conn" as ConnectionId, "bucket", "logs/", {
        abortSignal: controller.signal,
      }),
    );

    expect(objects.map((object) => object.key)).toEqual(["logs/a.txt"]);
    expect(commandOptions(harness)).toEqual({ abortSignal: controller.signal });
  });

  it("stops recursive listing before requests when already aborted", async () => {
    const controller = new AbortController();
    controller.abort();

    const objects = await collectRecursive(
      listObjectsRecursiveOperation(harness.host, "conn" as ConnectionId, "bucket", "logs/", {
        abortSignal: controller.signal,
      }),
    );

    expect(objects).toEqual([]);
    expect(harness.bundle).not.toHaveBeenCalled();
    expect(harness.runSdk).not.toHaveBeenCalled();
    expect(harness.send).not.toHaveBeenCalled();
  });

  it("stops recursive listing between yielded rows when aborted", async () => {
    const controller = new AbortController();
    harness.send.mockResolvedValueOnce({
      Contents: [
        { Key: "logs/a.txt", Size: 1 },
        { Key: "logs/b.txt", Size: 2 },
      ],
    });

    const keys: string[] = [];
    for await (const object of listObjectsRecursiveOperation(
      harness.host,
      "conn" as ConnectionId,
      "bucket",
      "logs/",
      { abortSignal: controller.signal },
    )) {
      keys.push(object.key);
      controller.abort();
    }

    expect(keys).toEqual(["logs/a.txt"]);
  });

  it("stops recursive listing before fetching the next page when aborted after a page", async () => {
    const controller = new AbortController();
    harness.send
      .mockResolvedValueOnce({
        Contents: [{ Key: "logs/a.txt", Size: 1 }],
        NextContinuationToken: "next",
      })
      .mockResolvedValueOnce({
        Contents: [{ Key: "logs/b.txt", Size: 2 }],
      });

    const keys: string[] = [];
    for await (const object of listObjectsRecursiveOperation(
      harness.host,
      "conn" as ConnectionId,
      "bucket",
      "logs/",
      { abortSignal: controller.signal },
    )) {
      keys.push(object.key);
      controller.abort();
    }

    expect(keys).toEqual(["logs/a.txt"]);
    expect(harness.send).toHaveBeenCalledTimes(1);
  });
});
