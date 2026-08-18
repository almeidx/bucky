import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import {
  commandInput,
  commandName,
  createObjectDataHarness,
  type ObjectDataHarness,
} from "./s3ObjectDataOperations.testHelpers.js";
import { createObjectOperation } from "./s3CreateObjectOperations.js";

describe("S3 create object operation", () => {
  let harness: ObjectDataHarness;

  beforeEach(() => {
    harness = createObjectDataHarness();
  });

  it("creates an exact trailing-slash folder marker without overwrite", async () => {
    harness.send.mockResolvedValueOnce({ ETag: '"folder-etag"' });

    const row = await createObjectOperation(harness.host, {
      connectionId: " conn " as ConnectionId,
      bucket: " bucket ",
      prefix: "projects/",
      name: "notes",
      kind: "folder",
      conflictPolicy: "cancel",
    });

    expect(commandName(harness)).toBe("PutObjectCommand");
    expect(commandInput(harness)).toEqual({
      Bucket: "bucket",
      Key: "projects/notes/",
      Body: "",
      ContentLength: 0,
      ContentType: undefined,
      IfNoneMatch: "*",
    });
    expect(row).toEqual({
      id: "prefix:projects/notes/",
      type: "prefix",
      key: "projects/notes/",
      displayName: "notes",
      size: 0,
      etag: '"folder-etag"',
      contentType: undefined,
      lastModified: undefined,
      storageClass: undefined,
    });
  });

  it("creates a zero-byte text object with its content type", async () => {
    harness.send.mockResolvedValueOnce({});

    const row = await createObjectOperation(harness.host, {
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      prefix: "",
      name: "notes.txt",
      kind: "text-file",
      conflictPolicy: "cancel",
    });

    expect(commandInput(harness)).toEqual({
      Bucket: "bucket",
      Key: "notes.txt",
      Body: "",
      ContentLength: 0,
      ContentType: "text/plain; charset=utf-8",
      IfNoneMatch: "*",
    });
    expect(row).toEqual(
      expect.objectContaining({
        id: "object:notes.txt",
        type: "object",
        key: "notes.txt",
        size: 0,
        contentType: "text/plain; charset=utf-8",
      }),
    );
  });

  it("reports an atomic conditional conflict without changing the existing object", async () => {
    harness.send.mockRejectedValueOnce({
      name: "PreconditionFailed",
      message: "At least one condition failed",
      $metadata: { httpStatusCode: 412, requestId: "REQ-CONFLICT" },
    });

    await expect(
      createObjectOperation(harness.host, {
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: "",
        name: "notes.txt",
        kind: "text-file",
        conflictPolicy: "cancel",
      }),
    ).rejects.toEqual(
      expect.objectContaining({
        category: "precondition-failed",
        title: "Name already exists",
        message: "A file named “notes.txt” already exists in this location.",
        providerRequestId: "REQ-CONFLICT",
      }),
    );
  });
});
