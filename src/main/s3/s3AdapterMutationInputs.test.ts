import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import {
  normalizeAdapterCopyInput,
  normalizeAdapterCreateObjectInput,
  normalizeAdapterDeleteInput,
  normalizeAdapterPutObjectInput,
} from "./s3AdapterMutationInputs.js";

describe("s3Adapter mutation inputs", () => {
  it("normalizes copy, put, and delete inputs while preserving abort signals", () => {
    const abortSignal = new AbortController().signal;
    const body = Readable.from(["payload"]);

    expect(
      normalizeAdapterCopyInput({
        connectionId: " conn " as ConnectionId,
        sourceBucket: " source ",
        sourceKey: " source.txt ",
        destinationBucket: " destination ",
        destinationKey: " destination.txt ",
        size: 12,
        abortSignal,
      }),
    ).toEqual({
      connectionId: "conn",
      sourceBucket: "source",
      sourceKey: " source.txt ",
      destinationBucket: "destination",
      destinationKey: " destination.txt ",
      size: 12,
      abortSignal,
    });

    expect(
      normalizeAdapterPutObjectInput({
        connectionId: " conn " as ConnectionId,
        bucket: " bucket ",
        key: " upload.txt ",
        body,
        size: 7,
        abortSignal,
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      key: " upload.txt ",
      body,
      size: 7,
      abortSignal,
    });

    expect(
      normalizeAdapterCreateObjectInput({
        connectionId: " conn " as ConnectionId,
        bucket: " bucket ",
        prefix: "projects/",
        name: "notes",
        kind: "folder",
        conflictPolicy: "cancel",
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      prefix: "projects/",
      name: "notes",
      kind: "folder",
      conflictPolicy: "cancel",
    });

    expect(
      normalizeAdapterDeleteInput({
        connectionId: " conn " as ConnectionId,
        bucket: " bucket ",
        keys: [" a.txt ", "b.txt"],
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      keys: [" a.txt ", "b.txt"],
    });
  });

  it("rejects malformed copy, put, and delete inputs", () => {
    expect(() =>
      normalizeAdapterCopyInput({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "bucket",
        sourceKey: "",
        destinationBucket: "bucket",
        destinationKey: "copy.txt",
      }),
    ).toThrow("Object key must not be empty.");
    expect(() =>
      normalizeAdapterPutObjectInput({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "upload.txt",
        body: ["not-readable"] as unknown as Readable,
      }),
    ).toThrow("Upload body must be a readable stream.");
    expect(() =>
      normalizeAdapterPutObjectInput({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "upload.txt",
        body: Readable.from(["payload"]),
        size: -1,
      }),
    ).toThrow("Upload size must be a non-negative number.");
    expect(() =>
      normalizeAdapterCreateObjectInput({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: "",
        name: "nested/name",
        kind: "folder",
        conflictPolicy: "cancel",
      }),
    ).toThrow("Names cannot contain a slash.");
    expect(() =>
      normalizeAdapterDeleteInput({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        keys: [],
      }),
    ).toThrow("Delete keys must not be empty.");
    expect(() =>
      normalizeAdapterDeleteInput({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        keys: ["ok", ""],
      }),
    ).toThrow("Object key must not be empty.");
  });
});
