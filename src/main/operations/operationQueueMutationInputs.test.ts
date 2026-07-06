import { describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import {
  normalizeDeleteInput,
  normalizeMetadataRewriteInput,
  normalizeTagEditInput,
} from "./operationQueueInputs.js";

const connectionId = "conn" as ConnectionId;

describe("operation queue mutation input normalization", () => {
  it("normalizes delete requests", () => {
    expect(
      normalizeDeleteInput({
        connectionId: " conn ",
        bucket: " bucket ",
        keys: [" root.txt "],
        prefixes: [" prefix/ "],
      }),
    ).toEqual({
      connectionId,
      bucket: "bucket",
      keys: [" root.txt "],
      prefixes: [" prefix/ "],
    });
  });

  it("rejects malformed delete requests", () => {
    const valid = {
      connectionId,
      bucket: "bucket",
      keys: ["root.txt"],
      prefixes: [],
    };

    expect(() => normalizeDeleteInput(undefined)).toThrow("Delete input must be an object");
    expect(() => normalizeDeleteInput({ ...valid, bucket: 123 })).toThrow(
      "Bucket must be a string",
    );
    expect(() => normalizeDeleteInput({ ...valid, keys: "root.txt" })).toThrow(
      "Delete keys must be an array",
    );
    expect(() => normalizeDeleteInput({ ...valid, keys: [123] })).toThrow(
      "Delete keys must contain only strings",
    );
    expect(() => normalizeDeleteInput({ ...valid, keys: [""] })).toThrow(
      "Delete keys must not contain empty object keys",
    );
    expect(() => normalizeDeleteInput({ ...valid, keys: [], prefixes: "prefix/" })).toThrow(
      "Delete prefixes must be an array",
    );
    expect(() => normalizeDeleteInput({ ...valid, keys: [], prefixes: [123] })).toThrow(
      "Delete prefixes must contain only strings",
    );
    expect(() => normalizeDeleteInput({ ...valid, keys: [], prefixes: [""] })).toThrow(
      "Delete prefixes must not contain empty prefixes",
    );
    expect(() =>
      normalizeDeleteInput({ ...valid, connectionId: " ", keys: [], prefixes: [] }),
    ).toThrow("Connection id must not be empty");
    expect(() => normalizeDeleteInput({ ...valid, keys: [], prefixes: [] })).toThrow(
      "Delete request must include at least one key or prefix",
    );
  });

  it("normalizes tag and metadata rewrite requests", () => {
    expect(
      normalizeTagEditInput({
        connectionId: " conn ",
        bucket: " bucket ",
        key: " manifest.json ",
        tags: { env: "prod" },
      }),
    ).toEqual({
      connectionId,
      bucket: "bucket",
      key: " manifest.json ",
      tags: { env: "prod" },
    });
    expect(
      normalizeMetadataRewriteInput({
        connectionId: " conn ",
        bucket: " bucket ",
        key: " manifest.json ",
        storageClass: " STANDARD ",
        contentType: " application/json ",
        contentDisposition: 42,
        contentEncoding: " ",
        cacheControl: " max-age=3600 ",
        userMetadata: { " x-amz-meta-owner ": "ops" },
      }),
    ).toEqual({
      connectionId,
      bucket: "bucket",
      key: " manifest.json ",
      storageClass: "STANDARD",
      contentType: "application/json",
      contentDisposition: undefined,
      contentEncoding: undefined,
      cacheControl: "max-age=3600",
      userMetadata: { owner: "ops" },
    });
  });

  it("rejects malformed tag edit requests", () => {
    const valid = {
      connectionId,
      bucket: "bucket",
      key: "manifest.json",
      tags: { env: "prod" },
    };

    expect(() => normalizeTagEditInput(undefined)).toThrow("Tag edit input must be an object");
    expect(() => normalizeTagEditInput({ ...valid, bucket: 123 })).toThrow(
      "Bucket must be a string",
    );
    expect(() => normalizeTagEditInput({ ...valid, key: 123 })).toThrow(
      "Object key must be a string",
    );
    expect(() => normalizeTagEditInput({ ...valid, key: "" })).toThrow(
      "Object key must not be empty",
    );
    expect(() => normalizeTagEditInput({ ...valid, tags: [] })).toThrow("Tags must be an object");
    expect(() => normalizeTagEditInput({ ...valid, tags: { env: 123 } })).toThrow(
      "Tags values must be strings",
    );
    expect(normalizeTagEditInput({ ...valid, tags: { " ": "prod" } }).tags).toEqual({
      " ": "prod",
    });
    expect(normalizeTagEditInput({ ...valid, tags: { Env: "stage", env: "prod" } }).tags).toEqual({
      Env: "stage",
      env: "prod",
    });
    expect(
      normalizeTagEditInput({
        ...valid,
        tags: Object.fromEntries(
          Array.from({ length: 11 }, (_item, index) => [`tag${index}`, "value"]),
        ),
      }).tags,
    ).toHaveProperty("tag10", "value");
  });

  it("rejects malformed metadata rewrite requests", () => {
    const valid = {
      connectionId,
      bucket: "bucket",
      key: "manifest.json",
      userMetadata: {},
    };

    expect(() => normalizeMetadataRewriteInput(undefined)).toThrow(
      "Metadata rewrite input must be an object",
    );
    expect(() => normalizeMetadataRewriteInput({ ...valid, bucket: 123 })).toThrow(
      "Bucket must be a string",
    );
    expect(() => normalizeMetadataRewriteInput({ ...valid, key: 123 })).toThrow(
      "Object key must be a string",
    );
    expect(() => normalizeMetadataRewriteInput({ ...valid, key: "" })).toThrow(
      "Object key must not be empty",
    );
    expect(() => normalizeMetadataRewriteInput({ ...valid, userMetadata: [] })).toThrow(
      "User metadata must be an object",
    );
    expect(() => normalizeMetadataRewriteInput({ ...valid, userMetadata: { " ": "ops" } })).toThrow(
      "User metadata keys must not be empty",
    );
    expect(() =>
      normalizeMetadataRewriteInput({
        ...valid,
        userMetadata: { "x-amz-meta-owner": "ops", Owner: "platform" },
      }),
    ).toThrow("User metadata keys are case-insensitive and must be unique");
    expect(() => normalizeMetadataRewriteInput({ ...valid, userMetadata: { owner: 123 } })).toThrow(
      "User metadata values must be strings",
    );
  });
});
