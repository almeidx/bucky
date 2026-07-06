import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { deleteObjectsOperation } from "./s3ObjectDataOperations.js";
import {
  commandInput,
  commandName,
  createObjectDataHarness,
  type ObjectDataHarness,
} from "./s3ObjectDataOperations.testHelpers.js";

describe("S3 object delete input operation", () => {
  let harness: ObjectDataHarness;

  beforeEach(() => {
    harness = createObjectDataHarness();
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
        message: "Deleted current version.",
      },
      {
        key: "folder/b.txt",
        status: "succeeded",
        message: "Deleted current version.",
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
      deleteObjectsOperation(harness.host, "conn" as ConnectionId, "bucket", []),
    ).rejects.toThrow("Delete keys must not be empty.");
    await expect(
      deleteObjectsOperation(harness.host, "conn" as ConnectionId, "bucket", [
        123 as unknown as string,
      ]),
    ).rejects.toThrow("Object key must be a string.");
    await expect(
      deleteObjectsOperation(harness.host, "conn" as ConnectionId, "bucket", [""]),
    ).rejects.toThrow("Object key must not be empty.");

    expect(harness.bundle).not.toHaveBeenCalled();
    expect(harness.runSdk).not.toHaveBeenCalled();
    expect(harness.send).not.toHaveBeenCalled();
  });
});
