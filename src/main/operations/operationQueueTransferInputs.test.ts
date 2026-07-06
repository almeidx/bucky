import { describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { normalizeDownloadInput, normalizeUploadInput } from "./operationQueueInputs.js";

const connectionId = "conn" as ConnectionId;

describe("operation queue transfer input normalization", () => {
  it("normalizes download requests", () => {
    expect(
      normalizeDownloadInput({
        connectionId: " conn ",
        bucket: " bucket ",
        keys: [" root.txt "],
        prefixes: [" prefix/ "],
        destination: " /tmp/download-root ",
        destinationKind: "directory",
        conflictPolicy: "overwrite",
      }),
    ).toEqual({
      connectionId,
      bucket: "bucket",
      keys: [" root.txt "],
      prefixes: [" prefix/ "],
      destination: " /tmp/download-root ",
      destinationKind: "directory",
      conflictPolicy: "overwrite",
    });
  });

  it("rejects malformed download requests", () => {
    const valid = {
      connectionId,
      bucket: "bucket",
      keys: ["file.txt"],
      prefixes: [],
      destination: "/tmp/download-root",
      conflictPolicy: "overwrite",
    };

    expect(() => normalizeDownloadInput(undefined)).toThrow("Download input must be an object");
    expect(() => normalizeDownloadInput({ ...valid, connectionId: 123 })).toThrow(
      "Connection id must be a string",
    );
    expect(() => normalizeDownloadInput({ ...valid, bucket: 123 })).toThrow(
      "Bucket must be a string",
    );
    expect(() => normalizeDownloadInput({ ...valid, keys: "file.txt" })).toThrow(
      "Download keys must be an array",
    );
    expect(() => normalizeDownloadInput({ ...valid, keys: [123] })).toThrow(
      "Download keys must contain only strings",
    );
    expect(() => normalizeDownloadInput({ ...valid, keys: [""] })).toThrow(
      "Download keys must not contain empty object keys",
    );
    expect(() => normalizeDownloadInput({ ...valid, keys: [], prefixes: "prefix/" })).toThrow(
      "Download prefixes must be an array",
    );
    expect(() => normalizeDownloadInput({ ...valid, keys: [], prefixes: [123] })).toThrow(
      "Download prefixes must contain only strings",
    );
    expect(() => normalizeDownloadInput({ ...valid, keys: [], prefixes: [""] })).toThrow(
      "Download prefixes must not contain empty prefixes",
    );
    expect(() => normalizeDownloadInput({ ...valid, destination: 123 })).toThrow(
      "Download destination must be a string",
    );
    expect(() => normalizeDownloadInput({ ...valid, destinationKind: "archive" })).toThrow(
      "Download destination kind is invalid",
    );
    expect(() => normalizeDownloadInput({ ...valid, conflictPolicy: "replace" })).toThrow(
      "Download conflict policy is invalid",
    );
    expect(() => normalizeDownloadInput({ ...valid, keys: [], prefixes: [] })).toThrow(
      "Download request must include at least one key or prefix",
    );
  });

  it("normalizes upload requests", () => {
    expect(
      normalizeUploadInput({
        connectionId: " conn ",
        bucket: " bucket ",
        prefix: "/docs",
        paths: ["/tmp/file.txt"],
        conflictPolicy: "skip",
      }),
    ).toEqual({
      connectionId,
      bucket: "bucket",
      prefix: "docs",
      paths: ["/tmp/file.txt"],
      conflictPolicy: "skip",
    });
  });

  it("rejects malformed upload requests", () => {
    const valid = {
      connectionId,
      bucket: "bucket",
      prefix: "",
      paths: ["/tmp/file.txt"],
      conflictPolicy: "overwrite",
    };

    expect(() => normalizeUploadInput(undefined)).toThrow("Upload input must be an object");
    expect(() => normalizeUploadInput({ ...valid, connectionId: 123 })).toThrow(
      "Connection id must be a string",
    );
    expect(() => normalizeUploadInput({ ...valid, prefix: 123 })).toThrow(
      "Upload prefix must be a string",
    );
    expect(() => normalizeUploadInput({ ...valid, paths: "/tmp/file.txt" })).toThrow(
      "Upload paths must be an array",
    );
    expect(() => normalizeUploadInput({ ...valid, paths: [123] })).toThrow(
      "Upload paths must contain only strings",
    );
    expect(() => normalizeUploadInput({ ...valid, paths: [""] })).toThrow(
      "Upload paths must not contain empty paths",
    );
    expect(() => normalizeUploadInput({ ...valid, paths: [] })).toThrow(
      "Upload request must include at least one local path",
    );
    expect(() => normalizeUploadInput({ ...valid, conflictPolicy: "rename" })).toThrow(
      "Remote conflict policy is invalid",
    );
  });
});
