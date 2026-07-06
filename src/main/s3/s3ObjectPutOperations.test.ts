import { Readable } from "node:stream";
import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { putObjectOperation } from "./s3ObjectDataOperations.js";
import {
  commandInput,
  commandName,
  commandOptions,
  createObjectDataHarness,
  type ObjectDataHarness,
} from "./s3ObjectDataOperations.testHelpers.js";

describe("S3 object put operation", () => {
  let harness: ObjectDataHarness;

  beforeEach(() => {
    harness = createObjectDataHarness();
  });

  it("normalizes upload identity before SDK put object", async () => {
    const controller = new AbortController();
    const body = Readable.from(["hello"]);
    harness.send.mockResolvedValueOnce({});

    await putObjectOperation(harness.host, {
      connectionId: " conn " as ConnectionId,
      bucket: " bucket ",
      key: " folder/upload.txt ",
      body,
      size: 5,
      abortSignal: controller.signal,
    });

    expect(commandName(harness)).toBe("PutObjectCommand");
    expect(commandInput(harness)).toEqual({
      Bucket: "bucket",
      Key: " folder/upload.txt ",
      Body: body,
      ContentLength: 5,
    });
    expect(commandOptions(harness)).toEqual({ abortSignal: controller.signal });
  });

  it("allows uploads without a known content length", async () => {
    const body = Readable.from(["hello"]);
    harness.send.mockResolvedValueOnce({});

    await putObjectOperation(harness.host, {
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "streamed.txt",
      body,
    });

    expect(commandName(harness)).toBe("PutObjectCommand");
    expect(commandInput(harness)).toEqual({
      Bucket: "bucket",
      Key: "streamed.txt",
      Body: body,
      ContentLength: undefined,
    });
  });

  it("rejects malformed upload bodies and sizes before SDK put object", async () => {
    await expect(
      putObjectOperation(harness.host, {
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "upload.txt",
        body: "not-stream" as unknown as Readable,
      }),
    ).rejects.toThrow("Upload body must be a readable stream.");
    await expect(
      putObjectOperation(harness.host, {
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "upload.txt",
        body: Readable.from(["hello"]),
        size: -1,
      }),
    ).rejects.toThrow("Upload size must be a non-negative number.");
    await expect(
      putObjectOperation(harness.host, {
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "upload.txt",
        body: Readable.from(["hello"]),
        size: Number.NaN,
      }),
    ).rejects.toThrow("Upload size must be a non-negative number.");

    expect(harness.bundle).not.toHaveBeenCalled();
    expect(harness.runSdk).not.toHaveBeenCalled();
    expect(harness.send).not.toHaveBeenCalled();
  });
});
