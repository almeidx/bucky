import { describe, expect, it } from "vitest";
import {
  localUploadPathBasename,
  normalizedRemoteUploadPrefix,
  optimisticUploadRows,
  remoteUploadKeyForLocalPath,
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
    expect(remoteUploadKeyForLocalPath("reports", "/tmp/archive/report.csv")).toBe(
      "reports/report.csv",
    );
  });

  it("deduplicates optimistic upload rows by destination key", () => {
    expect(
      optimisticUploadRows(
        ["/tmp/archive/report.csv", "/other/report.csv", "/tmp/archive/photo.jpg", "/tmp/"],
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
        id: "object:reports/tmp",
        key: "reports/tmp",
        displayName: "tmp",
        type: "object",
      },
    ]);
  });
});
