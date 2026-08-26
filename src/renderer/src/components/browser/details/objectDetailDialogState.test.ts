import { describe, expect, it } from "vitest";
import type { ConnectionId, HeadObjectDetails, TabId } from "../../../../../shared/types.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import {
  buildObjectDetailDialogState,
  objectDetailDialogIncludesTags,
  objectDetailDialogStaleStatus,
} from "./objectDetailDialogState.js";

const source: DialogSource = {
  bucket: "example-backups",
  connectionId: "connection-1" as ConnectionId,
  prefix: "",
  tabId: "tab-1" as TabId,
};

describe("objectDetailDialogState", () => {
  it("builds tag dialog state from object tags", () => {
    expect(buildObjectDetailDialogState("tags", source, details())).toEqual({
      kind: "tags",
      source,
      key: "reports/manifest.json",
      tags: "env=prod\nowner=ops",
      original: { env: "prod", owner: "ops" },
    });
  });

  it("builds empty tag dialog state when object tags are missing", () => {
    expect(buildObjectDetailDialogState("tags", source, details({ tags: undefined }))).toEqual({
      kind: "tags",
      source,
      key: "reports/manifest.json",
      tags: "",
      original: {},
    });
  });

  it("builds metadata dialog state with original normalized values", () => {
    expect(
      buildObjectDetailDialogState(
        "metadata",
        source,
        details({
          cacheControl: "max-age=60",
          contentDisposition: "",
          contentEncoding: undefined,
          contentType: "application/json",
          metadata: { owner: "ops", trace: "abc123" },
          storageClass: "Glacier",
        }),
      ),
    ).toEqual({
      kind: "metadata",
      source,
      key: "reports/manifest.json",
      contentType: "application/json",
      contentDisposition: "",
      contentEncoding: "",
      cacheControl: "max-age=60",
      userMetadata: "owner=ops\ntrace=abc123",
      storageClass: "Glacier",
      original: {
        contentType: "application/json",
        contentDisposition: undefined,
        contentEncoding: undefined,
        cacheControl: "max-age=60",
        userMetadata: { owner: "ops", trace: "abc123" },
      },
    });
  });

  it("builds presign dialog state with default expiry", () => {
    expect(buildObjectDetailDialogState("presign", source, details())).toEqual({
      kind: "presign",
      source,
      key: "reports/manifest.json",
      expires: 3600,
      filename: "",
    });
  });

  it("keeps preflight and stale-status rules by dialog kind", () => {
    expect(objectDetailDialogIncludesTags("tags")).toBe(true);
    expect(objectDetailDialogIncludesTags("metadata")).toBe(false);
    expect(objectDetailDialogIncludesTags("presign")).toBe(false);
    expect(objectDetailDialogStaleStatus("tags")).toBe(
      "Tag edit selection changed. Select the object again to edit tags.",
    );
    expect(objectDetailDialogStaleStatus("metadata")).toBe(
      "Metadata rewrite selection changed. Select the object again to rewrite metadata.",
    );
    expect(objectDetailDialogStaleStatus("presign")).toBe(
      "Presign selection changed. Select the object again to create a presigned URL.",
    );
  });
});

function details(patch: Partial<HeadObjectDetails> = {}): HeadObjectDetails {
  return {
    bucket: "example-backups",
    checksum: { sha256: "abc123" },
    contentDisposition: undefined,
    contentEncoding: undefined,
    contentType: "application/json",
    detectedRegion: "us-east-1",
    escapedKey: "reports/manifest.json",
    etag: "3fb17d47-1",
    key: "reports/manifest.json",
    lastModified: "2026-06-21T00:00:00.000Z",
    metadata: { owner: "ops" },
    s3Uri: "s3://example-backups/reports/manifest.json",
    size: 3481,
    storageClass: "Standard",
    tags: { env: "prod", owner: "ops" },
    ...patch,
  };
}
