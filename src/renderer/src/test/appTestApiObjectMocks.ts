import { vi } from "vitest";
import type { BuckyApi } from "../../../preload/api.js";
import { createObjectKey } from "../../../shared/modelCreateObject.js";
import { makeObjectRow } from "../../../shared/modelObjectRows.js";

export function makeObjectApiMocks(): Pick<
  BuckyApi,
  | "bucketVersioning"
  | "listPrefix"
  | "cancelListPrefixRequest"
  | "calculateFolderSize"
  | "createObject"
  | "directJump"
  | "headObject"
  | "preview"
  | "cancelPreviewRequest"
  | "presign"
> {
  return {
    bucketVersioning: vi.fn<BuckyApi["bucketVersioning"]>(async () => undefined),
    listPrefix: vi.fn<BuckyApi["listPrefix"]>(async () => ({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "prefix:configs/",
          type: "prefix",
          key: "configs/",
          displayName: "configs",
        },
        {
          id: "object:manifest.json",
          type: "object",
          key: "manifest.json",
          displayName: "manifest.json",
          size: 3481,
          lastModified: "2026-06-05T03:15:00.000Z",
          storageClass: "Standard",
          contentType: "application/json",
        },
        {
          id: "object:README.md",
          type: "object",
          key: "README.md",
          displayName: "README.md",
          size: 1200,
          lastModified: "2026-03-12T10:00:00.000Z",
          storageClass: "Standard",
          contentType: "text/markdown",
        },
      ],
      isTruncated: false,
      loadedCount: 3,
      statusMessage: "End of prefix.",
    })),
    cancelListPrefixRequest: vi.fn<BuckyApi["cancelListPrefixRequest"]>(),
    calculateFolderSize: vi.fn<BuckyApi["calculateFolderSize"]>(async (input) => ({
      bucket: input.bucket,
      prefix: input.prefix,
      objectCount: 0,
      totalBytes: 0,
    })),
    createObject: vi.fn<BuckyApi["createObject"]>(async (input) => {
      const key = createObjectKey(input.prefix, input.name, input.kind);
      return makeObjectRow({
        key,
        prefix: input.prefix,
        type: input.kind === "folder" ? "prefix" : "object",
        size: 0,
        contentType: input.kind === "text-file" ? "text/plain; charset=utf-8" : undefined,
      });
    }),
    directJump: vi.fn<BuckyApi["directJump"]>(async () => ({
      bucket: "example-backups",
      prefix: "configs/",
      treatedAs: "prefix",
      rows: {
        bucket: "example-backups",
        prefix: "configs/",
        rows: [
          {
            id: "object:configs/app.json",
            type: "object",
            key: "configs/app.json",
            displayName: "app.json",
            size: 100,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    })),
    headObject: vi.fn<BuckyApi["headObject"]>(
      async (_connectionId, _bucket, _key, includeTags = false) => ({
        bucket: "example-backups",
        key: "manifest.json",
        escapedKey: "manifest.json",
        s3Uri: "s3://example-backups/manifest.json",
        size: 3481,
        lastModified: "2026-06-05T03:15:00.000Z",
        etag: "3fb17d47-1",
        checksum: { sha256: "abc123" },
        storageClass: "Standard",
        contentType: "application/json",
        contentDisposition: "",
        contentEncoding: "",
        cacheControl: "",
        metadata: { owner: "ops" },
        tags: includeTags ? { env: "prod", team: "platform" } : undefined,
        detectedRegion: "us-east-1",
      }),
    ),
    preview: vi.fn<BuckyApi["preview"]>(async () => ({
      kind: "json",
      title: "manifest.json",
      contentType: "application/json",
      bytesFetched: 18,
      text: '{\n  "ok": true\n}',
    })),
    cancelPreviewRequest: vi.fn<BuckyApi["cancelPreviewRequest"]>(),
    presign: vi.fn<BuckyApi["presign"]>(async () => ({
      url: "https://signed.example.test",
      expiresInSeconds: 900,
      warnings: [],
    })),
  };
}
