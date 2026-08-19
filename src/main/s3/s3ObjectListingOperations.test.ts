import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { listObjectsRecursiveOperation } from "./s3ObjectDataOperations.js";
import {
  collectRecursive,
  commandInput,
  commandName,
  commandOptions,
  createObjectDataHarness,
  type ObjectDataHarness,
} from "./s3ObjectDataOperations.testHelpers.js";

describe("S3 object recursive listing operation", () => {
  let harness: ObjectDataHarness;

  beforeEach(() => {
    harness = createObjectDataHarness();
  });

  it("lists recursively across continuation tokens", async () => {
    harness.send
      .mockResolvedValueOnce({
        Contents: [{ Key: "logs/a.txt", Size: 1 }],
        NextContinuationToken: "next",
      })
      .mockResolvedValueOnce({
        Contents: [{ Key: "logs/b.txt", Size: 2 }],
      });

    const objects = await collectRecursive(
      listObjectsRecursiveOperation(harness.host, "conn" as ConnectionId, "bucket", "logs/"),
    );

    expect(objects.map((object) => object.key)).toEqual(["logs/a.txt", "logs/b.txt"]);
    expect(commandInput(harness, 1)).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Prefix: "logs/",
        ContinuationToken: "next",
      }),
    );
  });

  it("normalizes recursive list identity before provider reads", async () => {
    harness.send.mockResolvedValueOnce({
      Contents: [{ Key: " prefix/a.txt", Size: 1 }],
    });

    const objects = await collectRecursive(
      listObjectsRecursiveOperation(harness.host, " conn " as ConnectionId, " bucket ", " prefix/"),
    );

    expect(objects.map((object) => object.key)).toEqual([" prefix/a.txt"]);
    expect(commandName(harness)).toBe("ListObjectsV2Command");
    expect(commandInput(harness)).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Prefix: " prefix/",
      }),
    );
  });

  it("rejects malformed recursive list identity before provider reads", async () => {
    await expect(
      collectRecursive(
        listObjectsRecursiveOperation(harness.host, " " as ConnectionId, "bucket", "logs/"),
      ),
    ).rejects.toThrow("Connection id must not be empty.");
    await expect(
      collectRecursive(
        listObjectsRecursiveOperation(
          harness.host,
          "conn" as ConnectionId,
          null as unknown as string,
          "logs/",
        ),
      ),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      collectRecursive(
        listObjectsRecursiveOperation(
          harness.host,
          "conn" as ConnectionId,
          "bucket",
          123 as unknown as string,
        ),
      ),
    ).rejects.toThrow("Prefix must be a string.");

    expect(harness.bundle).not.toHaveBeenCalled();
    expect(harness.runSdk).not.toHaveBeenCalled();
    expect(harness.send).not.toHaveBeenCalled();
  });

  it("stops recursive listing when provider continuation tokens are malformed", async () => {
    harness.send
      .mockResolvedValueOnce({
        Contents: [{ Key: "logs/a.txt", Size: 1 }],
        NextContinuationToken: 123,
      })
      .mockResolvedValueOnce({
        Contents: [{ Key: "logs/b.txt", Size: 2 }],
      });

    const objects = await collectRecursive(
      listObjectsRecursiveOperation(harness.host, "conn" as ConnectionId, "bucket", "logs/"),
    );

    expect(objects.map((object) => object.key)).toEqual(["logs/a.txt"]);
    expect(harness.send).toHaveBeenCalledTimes(1);
  });

  it("continues recursive listing across pages without object rows", async () => {
    harness.send
      .mockResolvedValueOnce({
        NextContinuationToken: "next",
      })
      .mockResolvedValueOnce({
        Contents: [{ Key: "logs/final.txt", Size: 5 }],
      });

    const objects = await collectRecursive(
      listObjectsRecursiveOperation(harness.host, "conn" as ConnectionId, "bucket", "logs/"),
    );

    expect(objects.map((object) => object.key)).toEqual(["logs/final.txt"]);
    expect(commandInput(harness, 1)).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Prefix: "logs/",
        ContinuationToken: "next",
      }),
    );
  });

  it("keeps recursive list rows when provider timestamps are malformed", async () => {
    harness.send.mockResolvedValueOnce({
      Contents: [
        { Size: 9 },
        { Key: "", Size: 1 },
        {
          Key: "logs/bad-string.txt",
          Size: "1" as unknown as number,
          ETag: " \t ",
          LastModified: "not-a-date" as unknown as Date,
        },
        { Key: "logs/bad-date.txt", Size: Number.NaN, LastModified: new Date(Number.NaN) },
        { Key: "logs/good.txt", LastModified: new Date("2026-06-06T00:00:00.000Z") },
      ],
    });

    const objects = await collectRecursive(
      listObjectsRecursiveOperation(harness.host, "conn" as ConnectionId, "bucket", "logs/"),
    );

    expect(
      objects.map((object) => [object.key, object.size, object.etag, object.lastModified]),
    ).toEqual([
      ["logs/bad-string.txt", undefined, undefined, undefined],
      ["logs/bad-date.txt", undefined, undefined, undefined],
      ["logs/good.txt", undefined, undefined, "2026-06-06T00:00:00.000Z"],
    ]);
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
