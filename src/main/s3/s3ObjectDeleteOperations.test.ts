import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { deleteObjectsOperation } from "./s3ObjectDataOperations.js";
import {
  commandInput,
  commandName,
  commandOptions,
  createObjectDataHarness,
  type ObjectDataHarness,
} from "./s3ObjectDataOperations.testHelpers.js";

describe("S3 object delete operation", () => {
  let harness: ObjectDataHarness;

  beforeEach(() => {
    harness = createObjectDataHarness();
  });

  it("batches delete requests and returns per-key success outcomes", async () => {
    harness.send.mockResolvedValue({});

    const outcomes = await deleteObjectsOperation(
      harness.host,
      "conn" as ConnectionId,
      "bucket",
      Array.from({ length: 1001 }, (_, index) => `key-${index}`),
    );

    expect(commandName(harness, 0)).toBe("DeleteObjectsCommand");
    expect(
      (commandInput(harness, 0) as { Delete: { Objects: unknown[] } }).Delete.Objects,
    ).toHaveLength(1000);
    expect(
      (commandInput(harness, 1) as { Delete: { Objects: unknown[] } }).Delete.Objects,
    ).toHaveLength(1);
    expect(outcomes).toHaveLength(1001);
    expect(outcomes[0]).toEqual(expect.objectContaining({ key: "key-0", status: "succeeded" }));
  });

  it("returns per-key outcomes for partial delete batch errors", async () => {
    harness.send.mockResolvedValueOnce({
      Errors: [
        {
          Key: "blocked.txt",
          Code: "AccessDenied",
          Message: "Access denied",
        },
      ],
    });

    const outcomes = await deleteObjectsOperation(harness.host, "conn" as ConnectionId, "bucket", [
      "ok.txt",
      "blocked.txt",
    ]);

    expect(outcomes).toEqual([
      expect.objectContaining({
        key: "ok.txt",
        status: "succeeded",
      }),
      expect.objectContaining({
        key: "blocked.txt",
        status: "failed",
        error: expect.objectContaining({
          category: "access-denied",
          hint: expect.stringContaining("s3:DeleteObject"),
        }),
      }),
    ]);
  });

  it("ignores malformed delete batch errors that do not identify a key", async () => {
    harness.send.mockResolvedValueOnce({
      Errors: [
        {
          Code: "AccessDenied",
          Message: "Missing key in provider error",
        },
        {
          Key: 123,
          Code: "AccessDenied",
          Message: "Non-string key in provider error",
        },
      ],
    });

    const outcomes = await deleteObjectsOperation(harness.host, "conn" as ConnectionId, "bucket", [
      "first.txt",
      "second.txt",
    ]);

    expect(outcomes).toEqual([
      {
        key: "first.txt",
        status: "succeeded",
        message: "Delete request completed.",
      },
      {
        key: "second.txt",
        status: "succeeded",
        message: "Delete request completed.",
      },
    ]);
  });

  it("falls back for malformed delete batch error messages", async () => {
    harness.send.mockResolvedValueOnce({
      Errors: [
        {
          Key: "blocked.txt",
          Code: 123,
          Message: ["bad"],
        },
      ],
    });

    const outcomes = await deleteObjectsOperation(harness.host, "conn" as ConnectionId, "bucket", [
      "ok.txt",
      "blocked.txt",
    ]);

    expect(outcomes).toEqual([
      expect.objectContaining({
        key: "ok.txt",
        status: "succeeded",
      }),
      expect.objectContaining({
        key: "blocked.txt",
        status: "failed",
        message: "Delete failed for blocked.txt.",
      }),
    ]);
  });

  it("passes abort signals through delete SDK calls", async () => {
    const controller = new AbortController();
    harness.send.mockResolvedValue({});

    await deleteObjectsOperation(harness.host, "conn" as ConnectionId, "bucket", ["a.txt"], {
      abortSignal: controller.signal,
    });

    expect(commandOptions(harness)).toEqual({ abortSignal: controller.signal });
  });

  it("normalizes delete identity before SDK delete", async () => {
    harness.send.mockResolvedValueOnce({});

    const outcomes = await deleteObjectsOperation(
      harness.host,
      " conn " as ConnectionId,
      " bucket ",
      [" a.txt ", "folder/b.txt"],
    );

    expect(outcomes).toEqual([
      {
        key: " a.txt ",
        status: "succeeded",
        message: "Delete request completed.",
      },
      {
        key: "folder/b.txt",
        status: "succeeded",
        message: "Delete request completed.",
      },
    ]);
    expect(commandName(harness)).toBe("DeleteObjectsCommand");
    expect(commandInput(harness)).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Delete: {
          Objects: [{ Key: " a.txt " }, { Key: "folder/b.txt" }],
          Quiet: false,
        },
      }),
    );
  });

  it("rejects malformed delete identity before SDK delete", async () => {
    await expect(
      deleteObjectsOperation(harness.host, " " as ConnectionId, "bucket", ["a.txt"]),
    ).rejects.toThrow("Connection id must not be empty.");
    await expect(
      deleteObjectsOperation(harness.host, "conn" as ConnectionId, {} as unknown as string, [
        "a.txt",
      ]),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      deleteObjectsOperation(
        harness.host,
        "conn" as ConnectionId,
        "bucket",
        "a.txt" as unknown as string[],
      ),
    ).rejects.toThrow("Delete keys must be an array.");
    await expect(
      deleteObjectsOperation(harness.host, "conn" as ConnectionId, "bucket", [
        123 as unknown as string,
      ]),
    ).rejects.toThrow("Object key must be a string.");

    expect(harness.bundle).not.toHaveBeenCalled();
    expect(harness.runSdk).not.toHaveBeenCalled();
    expect(harness.send).not.toHaveBeenCalled();
  });
});
