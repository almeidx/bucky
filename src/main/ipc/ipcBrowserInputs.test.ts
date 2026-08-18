import { describe, expect, it } from "vitest";
import { DEFAULT_PRESIGN_SECONDS, MAX_SIGV4_PRESIGN_SECONDS } from "../../shared/constants.js";
import {
  normalizeCreateObjectRequest,
  normalizeListPrefixInput,
  normalizePresignRequest,
  normalizePreviewRequest,
  normalizeRequiredPath,
  normalizeRequiredRequestId,
} from "./ipcBrowserInputs.js";

describe("ipcBrowserInputs", () => {
  it("validates safe create object requests", () => {
    expect(
      normalizeCreateObjectRequest({
        connectionId: " conn ",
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
  });

  it.each([
    [undefined, "Create object request input must be an object."],
    [
      {
        connectionId: "conn",
        bucket: "bucket",
        prefix: "",
        name: "notes",
        kind: "object",
        conflictPolicy: "cancel",
      },
      "Create object kind must be folder or text-file.",
    ],
    [
      {
        connectionId: "conn",
        bucket: "bucket",
        prefix: "",
        name: "nested/name",
        kind: "folder",
        conflictPolicy: "cancel",
      },
      "Names cannot contain a slash.",
    ],
    [
      {
        connectionId: "conn",
        bucket: "bucket",
        prefix: "",
        name: "notes",
        kind: "folder",
        conflictPolicy: "overwrite",
      },
      "Create object conflict policy must be cancel.",
    ],
  ])("rejects unsafe create object input %#", (input, message) => {
    expect(() => normalizeCreateObjectRequest(input)).toThrow(message);
  });

  it("normalizes prefix list input while preserving literal prefixes", () => {
    expect(
      normalizeListPrefixInput({
        connectionId: " conn ",
        bucket: " bucket ",
        prefix: " logs/ ",
        continuationToken: " token ",
        requestId: " list-1 ",
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      prefix: " logs/ ",
      continuationToken: "token",
      requestId: "list-1",
    });
    expect(
      normalizeListPrefixInput({
        connectionId: "conn",
        bucket: "bucket",
        prefix: "",
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      prefix: "",
    });
  });

  it("normalizes preview input while preserving literal object keys", () => {
    expect(
      normalizePreviewRequest({
        connectionId: " conn ",
        bucket: " bucket ",
        key: " manifest.json ",
        requestId: " preview-1 ",
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      key: " manifest.json ",
      requestId: "preview-1",
    });
    expect(
      normalizePreviewRequest({
        connectionId: "conn",
        bucket: "bucket",
        key: "",
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      key: "",
    });
  });

  it("normalizes presign input expiry bounds and optional filenames", () => {
    expect(
      normalizePresignRequest({
        connectionId: " conn ",
        bucket: " bucket ",
        key: " manifest.json ",
        expiresInSeconds: "900",
        filename: 123,
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      key: " manifest.json ",
      expiresInSeconds: 900,
    });
    expect(
      normalizePresignRequest({
        connectionId: "conn",
        bucket: "bucket",
        key: "manifest.json",
        expiresInSeconds: MAX_SIGV4_PRESIGN_SECONDS + 120,
        filename: 'report "final".json',
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      key: "manifest.json",
      expiresInSeconds: MAX_SIGV4_PRESIGN_SECONDS,
      filename: 'report "final".json',
    });
    expect(
      normalizePresignRequest({
        connectionId: "conn",
        bucket: "bucket",
        key: "manifest.json",
        expiresInSeconds: 0.5,
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      key: "manifest.json",
      expiresInSeconds: 1,
    });
    expect(
      normalizePresignRequest({
        connectionId: "conn",
        bucket: "bucket",
        key: "manifest.json",
        expiresInSeconds: Number.NaN,
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      key: "manifest.json",
      expiresInSeconds: DEFAULT_PRESIGN_SECONDS,
    });
  });

  it("rejects malformed browser inputs with stable messages", () => {
    expect(() => normalizeListPrefixInput(undefined)).toThrow(
      "Prefix list input must be an object.",
    );
    expect(() =>
      normalizeListPrefixInput({
        connectionId: "conn",
        bucket: "bucket",
        prefix: 123,
      }),
    ).toThrow("Prefix must be a string.");
    expect(() =>
      normalizeListPrefixInput({
        connectionId: "conn",
        bucket: "bucket",
        prefix: "",
        continuationToken: " ",
      }),
    ).toThrow("Continuation token must be a non-empty string.");
    expect(() => normalizePreviewRequest(null)).toThrow("Preview request input must be an object.");
    expect(() =>
      normalizePreviewRequest({
        connectionId: "conn",
        bucket: "bucket",
        key: 123,
      }),
    ).toThrow("Object key must be a string.");
    expect(() => normalizePresignRequest([])).toThrow("Presign request input must be an object.");
  });

  it("normalizes cancellable request ids and direct-jump paths", () => {
    expect(normalizeRequiredRequestId(" request-1 ")).toBe("request-1");
    expect(() => normalizeRequiredRequestId(" ")).toThrow("Request id must be a non-empty string.");
    expect(() => normalizeRequiredRequestId(123)).toThrow("Request id must be a non-empty string.");
    expect(normalizeRequiredPath(" logs/ ")).toBe(" logs/ ");
    expect(() => normalizeRequiredPath(123)).toThrow("Path must be a string.");
  });
});
