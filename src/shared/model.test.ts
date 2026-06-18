import { describe, expect, it, vi } from "vitest";
import {
  buildRenamePlan,
  clampPresignExpiry,
  contentDispositionForFilename,
  createId,
  deleteConfirmationPlan,
  escapeKeyForDisplay,
  estimateLoadAll,
  filterRows,
  formatBytes,
  formatDuration,
  integrityDecision,
  isBucketVersioningVisible,
  isMultipartEtag,
  isSinglePartMd5Etag,
  localRelativePathForKey,
  makeObjectRow,
  metadataRewriteRestoreWarning,
  normalizeUserMetadataKey,
  normalizeUserMetadataRecord,
  parentPrefixFor,
  renameDestinationKeyForRow,
  sanitizeControlText,
  sanitizeLocalPathSegment,
  sortRows,
  validateMetadataRewrite,
  validateObjectTags,
} from "./model.js";
import { DEFAULT_PRESIGN_SECONDS } from "./constants.js";
import type { PresignRequest } from "./types.js";

describe("shared model invariants", () => {
  it("creates deterministic fallback ids when randomUUID is unavailable", () => {
    const originalCryptoDescriptor = Object.getOwnPropertyDescriptor(globalThis, "crypto");
    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(1234567890);
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.25);

    try {
      Object.defineProperty(globalThis, "crypto", {
        configurable: true,
        value: {},
      });

      expect(createId<"TabId">("tab")).toBe(
        `tab_${(1234567890).toString(36)}-${(0.25).toString(36).slice(2)}`,
      );
    } finally {
      nowSpy.mockRestore();
      randomSpy.mockRestore();
      if (originalCryptoDescriptor) {
        Object.defineProperty(globalThis, "crypto", originalCryptoDescriptor);
      } else {
        Reflect.deleteProperty(globalThis, "crypto");
      }
    }
  });

  it("escapes raw keys and control characters", () => {
    expect(escapeKeyForDisplay("a\nb\u0001")).toBe("a\\nb\\u0001");
    expect(escapeKeyForDisplay(" key ")).toBe("\\u0020key\\u0020");
    expect(escapeKeyForDisplay("a\rb")).toBe("a\\rb");
    expect(sanitizeControlText("safe\r\u001b[31m\u0000\nnext")).toBe(
      "safe\\u000d\\u001b[31m\\u0000\nnext",
    );
  });

  it("sanitizes local path segments without traversal", () => {
    expect(localRelativePathForKey("prefix/../evil\nname.txt", "prefix/")).toEqual([
      "_",
      "evil_name.txt",
    ]);
    expect(sanitizeLocalPathSegment("NUL")).toBe("_");
    expect(sanitizeLocalPathSegment("NUL.txt")).toBe("_");
    expect(sanitizeLocalPathSegment("com1.log")).toBe("_");
    expect(sanitizeLocalPathSegment("LPT9.csv")).toBe("_");
    expect(sanitizeLocalPathSegment(" ..\\nested/path\t ")).toBe("__nested_path_");
    expect(localRelativePathForKey("/")).toEqual(["_"]);
    expect(localRelativePathForKey("prefix/", "prefix/")).toEqual(["_"]);
  });

  it("calculates parent prefixes for explorer navigation", () => {
    expect(parentPrefixFor("")).toBe("");
    expect(parentPrefixFor("configs/")).toBe("");
    expect(parentPrefixFor("configs/database/")).toBe("configs/");
    expect(parentPrefixFor("configs/database")).toBe("configs/");
    expect(parentPrefixFor("configs//nested/")).toBe("configs//");
  });

  it("detects integrity modes without treating multipart ETags as MD5", () => {
    expect(isSinglePartMd5Etag('"d41d8cd98f00b204e9800998ecf8427e"')).toBe(true);
    expect(isMultipartEtag('"abc-4"')).toBe(true);
    expect(isMultipartEtag("")).toBe(false);
    expect(isMultipartEtag()).toBe(false);
    expect(isSinglePartMd5Etag('"abc-4"')).toBe(false);
    expect(isSinglePartMd5Etag("")).toBe(false);
    expect(isSinglePartMd5Etag()).toBe(false);
    expect(integrityDecision({})).toBe("length-only");
    expect(integrityDecision({ etag: '"abc-4"' })).toBe("length-only");
    expect(integrityDecision({ checksum: { sha256: "abc" } })).toBe("checksum");
  });

  it("treats enabled and suspended bucket versioning as visible", () => {
    expect(isBucketVersioningVisible("Enabled")).toBe(true);
    expect(isBucketVersioningVisible(" suspended ")).toBe(true);
    expect(isBucketVersioningVisible("Suspended")).toBe(true);
    expect(isBucketVersioningVisible(undefined)).toBe(false);
    expect(isBucketVersioningVisible("")).toBe(false);
  });

  it("sorts prefixes above objects and filters loaded rows", () => {
    const rows = [
      makeObjectRow({
        key: "older.bin",
        prefix: "",
        type: "object",
        size: 200,
        lastModified: "2026-01-01T00:00:00.000Z",
      }),
      makeObjectRow({
        key: "newer.bin",
        prefix: "",
        type: "object",
        size: 100,
        lastModified: "2026-02-01T00:00:00.000Z",
      }),
      makeObjectRow({
        key: "folder/",
        prefix: "",
        type: "folder-marker",
        size: 0,
        lastModified: "2026-03-01T00:00:00.000Z",
      }),
      makeObjectRow({
        key: "a/",
        prefix: "",
        type: "prefix",
        lastModified: "2026-04-01T00:00:00.000Z",
      }),
    ];
    expect(sortRows(rows, "name", "asc").map((row) => row.key)).toEqual([
      "a/",
      "folder/",
      "newer.bin",
      "older.bin",
    ]);
    expect(sortRows(rows, "size", "desc").map((row) => row.key)).toEqual([
      "a/",
      "folder/",
      "older.bin",
      "newer.bin",
    ]);
    expect(sortRows(rows, "lastModified", "desc").map((row) => row.key)).toEqual([
      "a/",
      "folder/",
      "newer.bin",
      "older.bin",
    ]);
    expect(filterRows(rows, "newer").map((row) => row.key)).toEqual(["newer.bin"]);
  });

  it("sorts additional table columns and filters by multiple loaded-row terms", () => {
    const rows = [
      makeObjectRow({
        key: "logs/cold.bin",
        prefix: "logs/",
        type: "object",
        storageClass: "GLACIER",
        contentType: "application/octet-stream",
      }),
      makeObjectRow({
        key: "logs/hot.json",
        prefix: "logs/",
        type: "object",
        size: 50,
        storageClass: "STANDARD",
        contentType: "application/json",
      }),
      makeObjectRow({
        key: "logs/archive/",
        prefix: "logs/",
        type: "prefix",
      }),
      makeObjectRow({
        key: "logs/marker/",
        prefix: "logs/",
        type: "folder-marker",
        storageClass: "STANDARD",
      }),
    ];

    expect(sortRows(rows, "type", "asc").map((row) => row.type)).toEqual([
      "prefix",
      "folder-marker",
      "object",
      "object",
    ]);
    expect(sortRows(rows, "storageClass", "asc").map((row) => row.key)).toEqual([
      "logs/archive/",
      "logs/marker/",
      "logs/cold.bin",
      "logs/hot.json",
    ]);
    expect(sortRows(rows, "size", "asc").map((row) => row.key)).toEqual([
      "logs/archive/",
      "logs/marker/",
      "logs/cold.bin",
      "logs/hot.json",
    ]);
    expect(filterRows(rows, "json hot").map((row) => row.key)).toEqual(["logs/hot.json"]);
    expect(filterRows(rows, "standard")).toEqual([]);
  });

  it("sorts rows with missing provider metadata predictably", () => {
    const rows = [
      makeObjectRow({
        key: "logs/known.bin",
        prefix: "logs/",
        type: "object",
        size: 1,
        lastModified: "2026-06-08T12:00:00.000Z",
        storageClass: "STANDARD",
      }),
      makeObjectRow({
        key: "logs/unknown.bin",
        prefix: "logs/",
        type: "object",
      }),
    ];
    const reversedRows = [...rows].reverse();

    expect(sortRows(rows, "size", "asc").map((row) => row.key)).toEqual([
      "logs/unknown.bin",
      "logs/known.bin",
    ]);
    expect(sortRows(rows, "size", "desc").map((row) => row.key)).toEqual([
      "logs/known.bin",
      "logs/unknown.bin",
    ]);
    expect(sortRows(rows, "lastModified", "asc").map((row) => row.key)).toEqual([
      "logs/unknown.bin",
      "logs/known.bin",
    ]);
    expect(sortRows(rows, "lastModified", "desc").map((row) => row.key)).toEqual([
      "logs/known.bin",
      "logs/unknown.bin",
    ]);
    expect(sortRows(rows, "storageClass", "asc").map((row) => row.key)).toEqual([
      "logs/unknown.bin",
      "logs/known.bin",
    ]);
    expect(sortRows(rows, "storageClass", "desc").map((row) => row.key)).toEqual([
      "logs/known.bin",
      "logs/unknown.bin",
    ]);
    expect(sortRows(reversedRows, "lastModified", "asc").map((row) => row.key)).toEqual([
      "logs/unknown.bin",
      "logs/known.bin",
    ]);
    expect(sortRows(reversedRows, "storageClass", "asc").map((row) => row.key)).toEqual([
      "logs/unknown.bin",
      "logs/known.bin",
    ]);
  });

  it("keeps ambiguous S3 prefix, object, and folder-marker rows distinct", () => {
    expect(makeObjectRow({ key: "foo", prefix: "", type: "object" })).toEqual(
      expect.objectContaining({
        id: "object:foo",
        displayName: "foo",
      }),
    );
    expect(makeObjectRow({ key: "foo/", prefix: "", type: "prefix" })).toEqual(
      expect.objectContaining({
        id: "prefix:foo/",
        displayName: "foo",
      }),
    );
    expect(makeObjectRow({ key: "foo/", prefix: "", type: "folder-marker" })).toEqual(
      expect.objectContaining({
        id: "folder-marker:foo/",
        displayName: "foo",
      }),
    );
    expect(makeObjectRow({ key: "foo//bar", prefix: "foo/", type: "object" }).displayName).toBe(
      "bar",
    );
    expect(makeObjectRow({ key: "foo//", prefix: "foo/", type: "prefix" }).displayName).toBe("/");
    expect(makeObjectRow({ key: "outside", prefix: "foo/", type: "prefix" }).displayName).toBe(
      "outside",
    );
    expect(
      makeObjectRow({ key: "outside", prefix: "foo/", type: "folder-marker" }).displayName,
    ).toBe("outside");
    expect(makeObjectRow({ key: "raw-key", prefix: "raw-key", type: "object" }).displayName).toBe(
      "raw-key",
    );
  });

  it("keeps root-like prefix and folder-marker rows readable", () => {
    const prefix = makeObjectRow({ key: "logs/", prefix: "logs/", type: "prefix" });
    const marker = makeObjectRow({ key: "/", prefix: "", type: "folder-marker" });

    expect(prefix).toEqual(
      expect.objectContaining({
        key: "logs/",
        displayName: "/",
      }),
    );
    expect(marker).toEqual(
      expect.objectContaining({
        key: "/",
        displayName: "/",
      }),
    );
  });

  it("renders row display names safely without changing raw S3 keys", () => {
    const rawKey = "prefix/ report\n\u001b[31m\t.txt ";
    const object = makeObjectRow({ key: rawKey, prefix: "prefix/", type: "object" });
    expect(object.key).toBe(rawKey);
    expect(object.displayName).toBe("\\u0020report\\n\\u001b[31m\\t.txt\\u0020");

    expect(makeObjectRow({ key: "prefix/  spaced  /", prefix: "prefix/", type: "prefix" })).toEqual(
      expect.objectContaining({ displayName: "\\u0020\\u0020spaced\\u0020\\u0020" }),
    );
    expect(
      makeObjectRow({ key: "prefix/\\name\u009b/", prefix: "prefix/", type: "folder-marker" }),
    ).toEqual(expect.objectContaining({ displayName: "\\\\name\\u009b" }));
  });

  it("uses typed confirmation for recursive deletes", () => {
    const plan = deleteConfirmationPlan({ bucket: "bucket", keys: [], prefixes: ["logs/"] });
    expect(plan.level).toBe("typed");
    expect(plan.typedValue).toBe("logs/");
    expect(plan.message).toContain("the total is still being discovered");
    expect(plan.message).toContain("Type the exact prefix");
  });

  it("keeps versioning and empty-selection delete confirmation wording explicit", () => {
    const versioned = deleteConfirmationPlan({
      bucket: "bucket",
      keys: ["archive.bin"],
      prefixes: [],
      versioned: true,
    });
    const empty = deleteConfirmationPlan({ bucket: "bucket", keys: [], prefixes: [] });

    expect(versioned.versioningWarning).toContain("delete marker");
    expect(versioned.versioningWarning).toContain("does not purge previous versions");
    expect(empty).toEqual(
      expect.objectContaining({
        level: "plain",
        message: "Delete selected object?",
        examples: [],
      }),
    );
  });

  it("names the count for small multi-object delete confirmations", () => {
    const plan = deleteConfirmationPlan({
      bucket: "bucket",
      keys: ["a", "b"],
      prefixes: [],
    });
    expect(plan.level).toBe("plain");
    expect(plan.message).toBe("Delete 2 selected objects?");
    expect(plan.examples).toEqual(["a", "b"]);
  });

  it("uses count and bucket-name confirmation for wider delete blast radius", () => {
    const countPlan = deleteConfirmationPlan({
      bucket: "bucket",
      keys: ["a", "b", "c", "d", "e", "f"],
      prefixes: [],
    });
    expect(countPlan.level).toBe("count");
    expect(countPlan.message).toBe("Delete 6 selected objects?");

    const multiPrefixPlan = deleteConfirmationPlan({
      bucket: "bucket",
      keys: [],
      prefixes: ["logs/", "tmp/"],
    });
    expect(multiPrefixPlan.level).toBe("typed");
    expect(multiPrefixPlan.typedValue).toBe("bucket");
    expect(multiPrefixPlan.message).toContain("Type the bucket name");
  });

  it("estimates load-all cost for partial and complete loaded sets", () => {
    const partial = estimateLoadAll(2500, true);
    const complete = estimateLoadAll(2500, false);

    expect(partial.estimatedObjects).toBe(10_000);
    expect(partial.estimatedListRequests).toBe(10);
    expect(partial.message).toContain("LIST requests");
    expect(partial.message).toContain("RAM");
    expect(complete.estimatedObjects).toBe(2500);
    expect(complete.estimatedListRequests).toBe(3);
  });

  it("plans move as copy then delete and flags large objects", () => {
    const plan = buildRenamePlan({
      sourceBucket: "a",
      destinationBucket: "b",
      sourcePrefix: "old/",
      destinationPrefix: "new/",
      rows: [
        makeObjectRow({
          key: "old/file.bin",
          prefix: "old/",
          type: "object",
          size: 6 * 1024 * 1024 * 1024,
        }),
      ],
    });
    expect(plan.items[0]?.destinationKey).toBe("new/file.bin");
    expect(plan.items[0]?.deleteOriginalAfterCopy).toBe(true);
    expect(plan.remoteConflictPolicy).toBe("cancel");
    expect(plan.requiresMultipartCopy).toBe(true);
  });

  it("plans copy without deleting source objects", () => {
    const plan = buildRenamePlan({
      operation: "copy",
      sourceBucket: "a",
      destinationBucket: "b",
      sourcePrefix: "old/",
      destinationPrefix: "new/",
      rows: [
        makeObjectRow({
          key: "old/file.bin",
          prefix: "old/",
          type: "object",
          size: 6 * 1024 * 1024 * 1024,
        }),
        makeObjectRow({ key: "old/folder/", prefix: "old/", type: "prefix" }),
      ],
    });

    expect(plan.operation).toBe("copy");
    expect(plan.items[0]?.destinationKey).toBe("new/file.bin");
    expect(plan.items[0]?.deleteOriginalAfterCopy).toBe(false);
    expect(plan.prefixItems).toEqual([
      {
        sourcePrefix: "old/folder/",
        destinationPrefix: "new/",
      },
    ]);
    expect(plan.warning).toContain("leaves originals in place");
  });

  it("plans folder-marker object moves without dropping the trailing slash", () => {
    const plan = buildRenamePlan({
      sourceBucket: "a",
      destinationBucket: "b",
      currentPrefix: "logs/",
      destinationPrefix: "archive/",
      rows: [
        makeObjectRow({ key: "logs/cache/", prefix: "logs/", type: "folder-marker", size: 0 }),
      ],
    });

    expect(plan.items).toEqual([
      expect.objectContaining({
        sourceKey: "logs/cache/",
        destinationKey: "archive/cache/",
      }),
    ]);
    expect(plan.prefixItems).toEqual([]);
  });

  it("plans recursive prefix moves without dropping prefix selections", () => {
    const plan = buildRenamePlan({
      sourceBucket: "a",
      destinationBucket: "b",
      sourcePrefix: "configs/",
      destinationPrefix: "archive/",
      rows: [makeObjectRow({ key: "configs/", prefix: "", type: "prefix" })],
    });

    expect(plan.items).toEqual([]);
    expect(plan.prefixItems).toEqual([
      {
        sourcePrefix: "configs/",
        destinationPrefix: "archive/",
      },
    ]);
    expect(plan.warning).toContain("copy followed by delete");
  });

  it("plans rename defaults without inventing prefixes or multipart requirements", () => {
    const objectPlan = buildRenamePlan({
      sourceBucket: "a",
      destinationBucket: "a",
      rows: [makeObjectRow({ key: "logs/report.txt", prefix: "logs/", type: "object" })],
    });
    const prefixPlan = buildRenamePlan({
      sourceBucket: "a",
      destinationBucket: "a",
      rows: [makeObjectRow({ key: "logs/", prefix: "", type: "prefix" })],
    });

    expect(objectPlan.items).toEqual([
      expect.objectContaining({
        sourceKey: "logs/report.txt",
        destinationKey: "report.txt",
        deleteOriginalAfterCopy: true,
      }),
    ]);
    expect(objectPlan.requiresMultipartCopy).toBe(false);
    expect(prefixPlan.prefixItems).toEqual([
      {
        sourcePrefix: "logs/",
        destinationPrefix: "",
      },
    ]);
    expect(
      renameDestinationKeyForRow(makeObjectRow({ key: "logs/", prefix: "", type: "prefix" }), ""),
    ).toBe("logs/");
    expect(
      renameDestinationKeyForRow(makeObjectRow({ key: "/", prefix: "", type: "object" }), ""),
    ).toBe("/");
  });

  it("treats system metadata fields as rewrite changes", () => {
    const warnings = validateMetadataRewrite({
      connectionId: "conn" as PresignRequest["connectionId"],
      bucket: "bucket",
      key: "key",
      contentDisposition: "attachment",
      userMetadata: {},
    });

    expect(warnings).toContain(
      "Changing system or user metadata has no in-place API; Bucky rewrites the object server-side with CopyObject and MetadataDirective=REPLACE. This may change the ETag and creates a new version on versioned buckets.",
    );
    expect(warnings).not.toContain("No metadata changes were provided.");
  });

  it("warns when metadata rewrite has no actual changes", () => {
    expect(
      validateMetadataRewrite({
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "key",
        userMetadata: {},
      }),
    ).toContain("No metadata changes were provided.");
  });

  it("validates user metadata keys before rewrite", () => {
    expect(normalizeUserMetadataKey(" x-amz-meta-Owner ")).toBe("Owner");
    expect(normalizeUserMetadataRecord({ " x-amz-meta-owner ": "ops" })).toEqual({
      owner: "ops",
    });
    expect(
      validateMetadataRewrite({
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "key",
        userMetadata: { " ": "ops" },
      }),
    ).toContain("User metadata keys cannot be empty.");
    expect(
      validateMetadataRewrite({
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "key",
        userMetadata: { "x-amz-meta-owner": "ops", owner: "platform" },
      }),
    ).toContain("User metadata keys are case-insensitive and must be unique.");
    expect(
      validateMetadataRewrite({
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "key",
        userMetadata: null as unknown as Record<string, string>,
      }),
    ).toContain("User metadata must be an object.");
    expect(
      validateMetadataRewrite({
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "key",
        userMetadata: ["owner=ops"] as unknown as Record<string, string>,
      }),
    ).toContain("User metadata must be an object.");
    expect(
      validateMetadataRewrite({
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "key",
        userMetadata: { owner: 123 as unknown as string },
      }),
    ).toContain("User metadata values must be strings.");
  });

  it("warns when metadata rewrite targets restore-required archive storage", () => {
    expect(metadataRewriteRestoreWarning("DEEP_ARCHIVE")).toContain("restored first");
    expect(metadataRewriteRestoreWarning("Glacier Flexible Retrieval")).toContain("restored first");
    expect(metadataRewriteRestoreWarning("GLACIER_IR")).toBeUndefined();
    expect(metadataRewriteRestoreWarning("Standard")).toBeUndefined();
    expect(
      validateMetadataRewrite({
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "archive.bin",
        storageClass: "DEEP_ARCHIVE",
        contentType: "application/octet-stream",
        userMetadata: {},
      }),
    ).toContain(
      "Metadata rewrite is unavailable for DEEP_ARCHIVE objects until they are restored first.",
    );
  });

  it("validates S3 object tag limits before writes", () => {
    expect(
      validateObjectTags(
        Object.fromEntries(Array.from({ length: 11 }, (_, index) => [`k${index}`, "v"])),
      ),
    ).toEqual([expect.stringContaining("at most 10 tags")]);
    expect(validateObjectTags({ "": "value" })).toEqual(["Tag keys cannot be empty."]);
    expect(validateObjectTags({ Env: "stage", env: "prod" })).toEqual([
      "Tag keys are case-insensitive and must be unique.",
    ]);
    expect(validateObjectTags({ "x-amz-meta-env": "stage", env: "prod" })).toEqual([]);
    expect(validateObjectTags(null)).toEqual(["Tags must be an object."]);
    expect(validateObjectTags(["env=prod"])).toEqual(["Tags must be an object."]);
    expect(validateObjectTags({ env: 123 as unknown as string })).toEqual([
      "Tag values must be strings.",
    ]);
    expect(validateObjectTags({ env: "prod" })).toEqual([]);
  });

  it("builds safe content-disposition overrides for presigned filenames", () => {
    const disposition = contentDispositionForFilename('résumé"\nreport.txt');
    const reserved = contentDispositionForFilename("report!*'().txt");
    const c1Control = contentDispositionForFilename("report\u0085next.txt");
    const pathLike = contentDispositionForFilename("reports/manifest\\latest.json");

    expect(disposition).toBe(
      'attachment; filename="r_sum_\\"_report.txt"; filename*=UTF-8\'\'r%C3%A9sum%C3%A9%22_report.txt',
    );
    expect(reserved).toBe(
      "attachment; filename=\"report!*'().txt\"; filename*=UTF-8''report%21%2A%27%28%29.txt",
    );
    expect(c1Control).toBe(
      "attachment; filename=\"report_next.txt\"; filename*=UTF-8''report_next.txt",
    );
    expect(pathLike).toBe(
      "attachment; filename=\"reports_manifest_latest.json\"; filename*=UTF-8''reports_manifest_latest.json",
    );
    expect(disposition).not.toContain("\n");
    expect(c1Control).not.toContain("\u0085");
    expect(c1Control).not.toContain("%C2%85");
    expect(pathLike).not.toContain("/");
    expect(pathLike).not.toContain("\\");
    expect(pathLike).not.toContain("%2F");
    expect(pathLike).not.toContain("%5C");
    expect(contentDispositionForFilename("   ")).toBeUndefined();
    expect(contentDispositionForFilename(123)).toBeUndefined();
  });

  it("formats byte counts and presign clamp durations for user-facing warnings", () => {
    expect(formatBytes()).toBe("-");
    expect(formatBytes(999)).toBe("999 B");
    expect(formatBytes(1024)).toBe("1.00 KiB");
    expect(formatBytes(10 * 1024)).toBe("10.0 KiB");
    expect(formatBytes(5 * 1024 * 1024 * 1024 * 1024)).toBe("5.00 TiB");

    expect(formatDuration(59)).toBe("59s");
    expect(formatDuration(90)).toBe("2m");
    expect(formatDuration(7200)).toBe("2h");
    expect(formatDuration(172_800)).toBe("2d");
  });

  it("clamps presign expiry to session lifetime", () => {
    const request: PresignRequest = {
      connectionId: "conn" as PresignRequest["connectionId"],
      bucket: "bucket",
      key: "key",
      expiresInSeconds: 10_000,
    };
    const result = clampPresignExpiry(request, new Date(Date.now() + 120_000).toISOString());
    expect(result.expiresInSeconds).toBeLessThanOrEqual(120);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it("normalizes malformed presign expiry inputs before clamping", () => {
    const request: PresignRequest = {
      connectionId: "conn" as PresignRequest["connectionId"],
      bucket: "bucket",
      key: "key",
      expiresInSeconds: Number.NaN,
    };

    expect(clampPresignExpiry(request).expiresInSeconds).toBe(DEFAULT_PRESIGN_SECONDS);
    expect(clampPresignExpiry({ ...request, expiresInSeconds: 0 }).expiresInSeconds).toBe(1);
    expect(clampPresignExpiry({ ...request, expiresInSeconds: 90.8 }).expiresInSeconds).toBe(90);
    expect(
      clampPresignExpiry({ ...request, expiresInSeconds: "900" as unknown as number })
        .expiresInSeconds,
    ).toBe(900);
  });

  it("warns for temporary presign credentials even when expiration is unknown", () => {
    const request: PresignRequest = {
      connectionId: "conn" as PresignRequest["connectionId"],
      bucket: "bucket",
      key: "key",
      expiresInSeconds: 10_000,
    };

    const unknown = clampPresignExpiry(request, undefined, true);
    const malformed = clampPresignExpiry(request, "not-a-date", true);

    expect(unknown.expiresInSeconds).toBe(10_000);
    expect(unknown.warnings).toContain(
      "This connection uses temporary credentials; the URL expires when the session token expires.",
    );
    expect(malformed.expiresInSeconds).toBe(10_000);
    expect(malformed.warnings).toContain(
      "Session expiration could not be parsed; expiry was not session-clamped.",
    );
  });

  it("warns when temporary presign credentials are already expired", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-13T12:00:00.000Z"));
    try {
      const request: PresignRequest = {
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "key",
        expiresInSeconds: 900,
      };

      const result = clampPresignExpiry(request, "2026-06-13T11:59:30.000Z", true);

      expect(result.expiresInSeconds).toBe(1);
      expect(result.warnings).toContain(
        "Session expiration is already past; refresh credentials before sharing this URL.",
      );
      expect(result.warnings).toContain("Expiry was clamped to 1s.");
    } finally {
      vi.useRealTimers();
    }
  });
});
