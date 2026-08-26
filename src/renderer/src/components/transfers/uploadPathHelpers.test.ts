import { describe, expect, it } from "vitest";
import {
  localUploadPathBasename,
  normalizedRemoteUploadPrefix,
  optimisticUploadRows,
  remoteUploadKeyForLocalPath,
  uploadDestinationCollisions,
} from "./uploadPathHelpers.js";

describe("uploadPathHelpers", () => {
  it("normalizes local upload paths into remote object keys", () => {
    expect(localUploadPathBasename("/tmp/archive/report.csv")).toBe("report.csv");
    expect(localUploadPathBasename("C:\\tmp\\archive\\report.csv")).toBe("report.csv");
    expect(localUploadPathBasename("/tmp/archive/")).toBe("archive");
    expect(localUploadPathBasename("")).toBeUndefined();
    expect(normalizedRemoteUploadPrefix("reports")).toBe("reports/");
    expect(normalizedRemoteUploadPrefix("reports/")).toBe("reports/");
    expect(normalizedRemoteUploadPrefix("")).toBe("");
    expect(
      remoteUploadKeyForLocalPath("reports", {
        path: "/tmp/archive/report.csv",
        kind: "file",
      }),
    ).toBe("reports/report.csv");
    expect(
      remoteUploadKeyForLocalPath("reports", {
        path: "C:\\tmp\\archive\\nested\\",
        kind: "directory",
      }),
    ).toBe("reports/nested/");
  });

  it("renders explicit directories as slash-terminated prefix rows", () => {
    expect(
      optimisticUploadRows(
        [
          { path: "/tmp/archive/report.csv", kind: "file" },
          { path: "/tmp/archive/site", kind: "directory" },
          { path: "C:\\workspace\\nested", kind: "directory" },
        ],
        "reports",
      ).map((row) => ({ id: row.id, key: row.key, displayName: row.displayName, type: row.type })),
    ).toEqual([
      {
        id: "object:reports/report.csv",
        key: "reports/report.csv",
        displayName: "report.csv",
        type: "object",
      },
      {
        id: "prefix:reports/site/",
        key: "reports/site/",
        displayName: "site",
        type: "prefix",
      },
      {
        id: "prefix:reports/nested/",
        key: "reports/nested/",
        displayName: "nested",
        type: "prefix",
      },
    ]);
  });

  it("does not infer directory identity from file size or trailing separators", () => {
    expect(
      optimisticUploadRows([{ path: "/tmp/zero-byte-file/", kind: "file" }], "").map((row) => ({
        key: row.key,
        type: row.type,
      })),
    ).toEqual([{ key: "zero-byte-file", type: "object" }]);
  });

  it("deduplicates optimistic upload rows by destination key and kind", () => {
    expect(
      optimisticUploadRows(
        [
          { path: "/tmp/archive/report.csv", kind: "file" },
          { path: "/other/report.csv", kind: "file" },
          { path: "/tmp/archive/photo.jpg", kind: "file" },
          { path: "/tmp/site", kind: "directory" },
          { path: "C:\\other\\site\\", kind: "directory" },
          { path: "/tmp/", kind: "file" },
        ],
        "reports",
      ).map((row) => ({
        id: row.id,
        key: row.key,
        displayName: row.displayName,
        type: row.type,
      })),
    ).toEqual([
      {
        id: "object:reports/report.csv",
        key: "reports/report.csv",
        displayName: "report.csv",
        type: "object",
      },
      {
        id: "object:reports/photo.jpg",
        key: "reports/photo.jpg",
        displayName: "photo.jpg",
        type: "object",
      },
      {
        id: "prefix:reports/site/",
        key: "reports/site/",
        displayName: "site",
        type: "prefix",
      },
      {
        id: "object:reports/tmp",
        key: "reports/tmp",
        displayName: "tmp",
        type: "object",
      },
    ]);
  });

  it("finds local roots that map to the same remote destination", () => {
    expect(
      uploadDestinationCollisions(
        [
          { path: "/workspace/alpha/report.csv", kind: "file" },
          { path: "/workspace/beta/report.csv", kind: "file" },
          { path: "/workspace/alpha/site", kind: "directory" },
          { path: "C:\\workspace\\beta\\site\\", kind: "directory" },
          { path: "/workspace/unique.json", kind: "file" },
        ],
        "reports",
      ),
    ).toEqual([
      {
        destinationKey: "reports/report.csv",
        entries: [
          { path: "/workspace/alpha/report.csv", kind: "file" },
          { path: "/workspace/beta/report.csv", kind: "file" },
        ],
      },
      {
        destinationKey: "reports/site/",
        entries: [
          { path: "/workspace/alpha/site", kind: "directory" },
          { path: "C:\\workspace\\beta\\site\\", kind: "directory" },
        ],
      },
    ]);
  });
});
