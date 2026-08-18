import { describe, expect, it } from "vitest";
import {
  isSameDeleteBucketDialog,
  isSameDeleteDialog,
  isSameDialogSource,
  isSameDownloadDialog,
  isSameMetadataDialog,
  isSameRegionMismatchDialog,
  isSameRenameDialog,
  isSameTagsDialog,
  isSameUploadDialog,
} from "./dialogSourceComparisons.js";
import {
  bucketSummary,
  connectionSource,
  deleteBucketDialog,
  deleteDialog,
  downloadDialog,
  metadataDialog,
  regionDialog,
  renameDialog,
  rows,
  source,
  tabWith,
  uploadDialog,
} from "./dialogSourceTestHelpers.js";

describe("dialogSourceComparisons", () => {
  it("matches transfer and delete dialog identity by kind and source", () => {
    const download = downloadDialog();
    const upload = uploadDialog();
    const bucket = bucketSummary();

    expect(isSameDialogSource(source, source)).toBe(true);
    expect(isSameDialogSource({ ...source, prefix: "other/" }, source)).toBe(false);
    expect(isSameDownloadDialog(download, download)).toBe(true);
    expect(isSameDownloadDialog(downloadDialog({ keys: ["other.json"] }), download)).toBe(false);
    expect(isSameUploadDialog(upload, upload)).toBe(true);
    expect(isSameUploadDialog(uploadDialog({ prefix: "other/" }), upload)).toBe(false);
    expect(
      isSameUploadDialog(
        uploadDialog({ entries: [{ path: "/tmp/manifest.json", kind: "directory" }] }),
        upload,
      ),
    ).toBe(false);
    expect(isSameDeleteDialog(deleteDialog(), source, ["logs/manifest.json"], [])).toBe(true);
    expect(
      isSameDeleteDialog(
        { ...deleteDialog(), typed: "logs/manifest.json" },
        source,
        ["logs/manifest.json"],
        [],
      ),
    ).toBe(true);
    expect(isSameDeleteBucketDialog(deleteBucketDialog(bucket), bucket, connectionSource)).toBe(
      true,
    );
  });

  it("matches object operation dialog identity by source, rows, and target", () => {
    expect(
      isSameRenameDialog(
        renameDialog(),
        source,
        rows,
        "archive",
        "logs/",
        "move",
        "cancel",
        "manifest.json",
      ),
    ).toBe(true);
    expect(
      isSameRenameDialog(
        renameDialog(),
        source,
        rows,
        "other",
        "logs/",
        "move",
        "cancel",
        "manifest.json",
      ),
    ).toBe(false);
    expect(
      isSameTagsDialog(
        { kind: "tags", source, key: "logs/manifest.json", tags: "a=b" },
        source,
        "logs/manifest.json",
        "a=b",
      ),
    ).toBe(true);
    expect(
      isSameTagsDialog(
        { kind: "tags", source, key: "logs/manifest.json", tags: "a=b" },
        source,
        "logs/manifest.json",
        "owner=ops",
      ),
    ).toBe(false);
  });

  it("matches metadata and region dialogs", () => {
    const metadata = metadataDialog();
    const region = regionDialog();

    expect(isSameMetadataDialog(metadata, metadata)).toBe(true);
    expect(isSameMetadataDialog(metadataDialog({ userMetadata: "owner=qa" }), metadata)).toBe(
      false,
    );
    expect(
      isSameMetadataDialog(
        metadataDialog({ original: { ...metadata.original, userMetadata: { owner: "qa" } } }),
        metadata,
      ),
    ).toBe(false);
    expect(isSameRegionMismatchDialog(region, region)).toBe(true);
    expect(
      isSameRegionMismatchDialog(regionDialog({ retryPath: "s3://other/logs/" }), region),
    ).toBe(false);
    expect(
      isSameRegionMismatchDialog(regionDialog({ retryTab: tabWith({ prefix: "other/" }) }), region),
    ).toBe(false);
  });
});
