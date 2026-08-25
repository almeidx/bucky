import type {
  BucketSummary,
  DirectJumpResult,
  HeadObjectDetails,
  ListPrefixInput,
  ListPrefixResult,
  PresignResult,
  PreviewRequest,
  PreviewResult,
} from "../shared/types.js";

const LARGE_LIST_ROW_COUNT = 2_000;

export function makeBuckets(): BucketSummary[] {
  const buckets: BucketSummary[] = [
    { name: "example-backups", status: "verified", manuallyPinned: false },
    { name: "marketplace-assets", status: "verified", manuallyPinned: false },
    { name: "municipal-data", status: "verified", manuallyPinned: false },
    { name: "db-snapshots", status: "verified", manuallyPinned: false },
    { name: "static-cdn", status: "verified", manuallyPinned: false },
    { name: "tf-state", status: "verified", manuallyPinned: false },
  ];
  return process.env.BUCKY_E2E_LONG_BUCKET_NAME === "1"
    ? [{ name: "a".repeat(63), status: "verified", manuallyPinned: false }, ...buckets]
    : buckets;
}

export function makeListPrefixResult(input: ListPrefixInput): ListPrefixResult {
  if (["1", "paged"].includes(process.env.BUCKY_E2E_LARGE_LIST ?? "")) {
    return makeLargeListPrefixResult(input);
  }
  return {
    bucket: input.bucket,
    prefix: input.prefix,
    rows: [
      {
        id: "prefix:configs/",
        type: "prefix",
        key: "configs/",
        displayName: "configs",
        size: 61_440,
      },
      {
        id: "prefix:database/",
        type: "prefix",
        key: "database/",
        displayName: "database",
        size: 10_951_162_880,
      },
      {
        id: "prefix:volumes/",
        type: "prefix",
        key: "volumes/",
        displayName: "volumes",
        size: 32_444_071_444,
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
    loadedCount: 5,
    statusMessage: "End of prefix.",
  };
}

function makeLargeListPrefixResult(input: ListPrefixInput): ListPrefixResult {
  const paged = process.env.BUCKY_E2E_LARGE_LIST === "paged";
  const startIndex = paged && input.continuationToken === "large-page-2" ? 1_000 : 0;
  const endIndex = paged ? startIndex + 1_000 : LARGE_LIST_ROW_COUNT;
  const isTruncated = endIndex < LARGE_LIST_ROW_COUNT;
  return {
    bucket: input.bucket,
    prefix: input.prefix,
    rows: Array.from({ length: endIndex - startIndex }, (_row, pageIndex) => {
      const index = startIndex + pageIndex;
      const paddedIndex = String(index + 1).padStart(4, "0");
      return {
        id: `object:large/object-${paddedIndex}.json`,
        type: "object",
        key: `large/object-${paddedIndex}.json`,
        displayName: `object-${paddedIndex}.json`,
        size: 1024 + index,
        lastModified: "2026-06-05T03:15:00.000Z",
        storageClass: "Standard",
        contentType: "application/json",
      };
    }),
    continuationToken: isTruncated ? "large-page-2" : undefined,
    isTruncated,
    loadedCount: endIndex,
    statusMessage: isTruncated ? "More rows available." : "End of prefix.",
  };
}

export function makeDirectJumpResult(): DirectJumpResult {
  return {
    bucket: "example-backups",
    prefix: "",
    selectedKey: "manifest.json",
    treatedAs: "object",
  };
}

export function makeHeadObjectDetails(bucket: string, key: string): HeadObjectDetails {
  return {
    bucket,
    key,
    escapedKey: encodeURIComponent(key),
    s3Uri: `s3://${bucket}/${key}`,
    size: 3481,
    lastModified: "2026-06-05T03:15:00.000Z",
    etag: "3fb17d47-1",
    storageClass: "Standard",
    contentType: "application/json",
    contentDisposition: "",
    contentEncoding: "",
    cacheControl: "",
    metadata: {},
    tags: { env: "prod", team: "platform" },
  };
}

export function makePreviewResult(request: PreviewRequest): PreviewResult {
  return {
    kind: "json",
    title: request.key,
    contentType: "application/json",
    bytesFetched: 64,
    text: '{\n  "status": "ok"\n}',
  };
}

export function makePresignResult(): PresignResult {
  return {
    url: "https://signed.example.test/manifest.json",
    expiresInSeconds: 900,
    warnings: [],
  };
}
