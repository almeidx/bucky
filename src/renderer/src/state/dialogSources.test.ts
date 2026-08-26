import { describe, expect, it } from "vitest";
import type { ConnectionId } from "../../../shared/types.js";
import {
  isActiveBucketSelectionSource,
  isActiveConnectionDialogSource,
  isActiveConnectionSelectionSource,
  isActiveCopyContextSource,
  isActiveDialogSource,
} from "./dialogSourceActiveGuards.js";
import {
  bucketSelectionSourceFromTab,
  connectionDialogSourceFromTab,
  connectionSelectionSourceFromTab,
  dialogSourceFromTab,
} from "./dialogSourceFactories.js";
import {
  isActiveConnectionDialogSourceInState,
  isActiveDialogSourceInState,
  isConnectionSelectionTargetInState,
  isTabActivationTargetInState,
} from "./dialogSourceStateGuards.js";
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
  connectionId,
  connectionSource,
  makeState,
  rows,
  source,
  tab,
  tabWith,
} from "./dialogSourceBaseTestFixtures.js";
import {
  deleteBucketDialog,
  deleteDialog,
  downloadDialog,
  metadataDialog,
  regionDialog,
  renameDialog,
  uploadDialog,
} from "./dialogSourceDialogTestFixtures.js";
import type { MetadataDialogValues } from "./dialogState.js";
import {
  areBrowseTabsSameLocation,
  areMetadataDialogValuesEqual,
  areObjectRowsEqual,
  areStringArraysEqual,
  areStringRecordsEqual,
} from "./dialogValueComparisons.js";

const bucket = bucketSummary();
const download = downloadDialog();
const upload = uploadDialog();
const metadata = metadataDialog();
const region = regionDialog();

const dialogIdentityCases = [
  {
    name: "dialog source",
    matches: [() => isSameDialogSource(source, source)],
    differs: [() => isSameDialogSource({ ...source, prefix: "other/" }, source)],
  },
  {
    name: "download",
    matches: [() => isSameDownloadDialog(download, download)],
    differs: [() => isSameDownloadDialog(downloadDialog({ keys: ["other.json"] }), download)],
  },
  {
    name: "upload",
    matches: [() => isSameUploadDialog(upload, upload)],
    differs: [
      () => isSameUploadDialog(uploadDialog({ prefix: "other/" }), upload),
      () =>
        isSameUploadDialog(
          uploadDialog({ entries: [{ path: "/tmp/manifest.json", kind: "directory" }] }),
          upload,
        ),
    ],
  },
  {
    name: "delete",
    matches: [
      () => isSameDeleteDialog(deleteDialog(), source, ["logs/manifest.json"], []),
      () =>
        isSameDeleteDialog(
          { ...deleteDialog(), typed: "logs/manifest.json" },
          source,
          ["logs/manifest.json"],
          [],
        ),
    ],
    differs: [],
  },
  {
    name: "delete bucket",
    matches: [() => isSameDeleteBucketDialog(deleteBucketDialog(bucket), bucket, connectionSource)],
    differs: [],
  },
  {
    name: "rename",
    matches: [
      () =>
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
    ],
    differs: [
      () =>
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
    ],
  },
  {
    name: "tags",
    matches: [
      () =>
        isSameTagsDialog(
          { kind: "tags", source, key: "logs/manifest.json", tags: "a=b", original: {} },
          source,
          "logs/manifest.json",
          "a=b",
          {},
        ),
    ],
    differs: [
      () =>
        isSameTagsDialog(
          { kind: "tags", source, key: "logs/manifest.json", tags: "a=b", original: {} },
          source,
          "logs/manifest.json",
          "owner=ops",
          {},
        ),
      () =>
        isSameTagsDialog(
          { kind: "tags", source, key: "logs/manifest.json", tags: "a=b", original: {} },
          source,
          "logs/manifest.json",
          "a=b",
          { owner: "ops" },
        ),
    ],
  },
  {
    name: "metadata",
    matches: [() => isSameMetadataDialog(metadata, metadata)],
    differs: [
      () => isSameMetadataDialog(metadataDialog({ userMetadata: "owner=qa" }), metadata),
      () =>
        isSameMetadataDialog(
          metadataDialog({ original: { ...metadata.original, userMetadata: { owner: "qa" } } }),
          metadata,
        ),
    ],
  },
  {
    name: "region mismatch",
    matches: [() => isSameRegionMismatchDialog(region, region)],
    differs: [
      () => isSameRegionMismatchDialog(regionDialog({ retryPath: "s3://other/logs/" }), region),
      () =>
        isSameRegionMismatchDialog(
          regionDialog({ retryTab: tabWith({ prefix: "other/" }) }),
          region,
        ),
    ],
  },
];

describe("dialogSourceActivity", () => {
  it("builds and matches object dialog sources", () => {
    expect(dialogSourceFromTab(tab)).toEqual(source);
    expect(dialogSourceFromTab(tabWith({ bucket: undefined }))).toBeUndefined();
    expect(dialogSourceFromTab(tabWith({ connectionId: undefined }))).toBeUndefined();
    expect(isActiveDialogSource(tab, source)).toBe(true);
    expect(isActiveDialogSource(undefined, source)).toBe(false);
    expect(isActiveDialogSource(tabWith({ prefix: "other/" }), source)).toBe(false);
    expect(isActiveDialogSourceInState(makeState(tab), source)).toBe(true);
    expect(isActiveDialogSourceInState(makeState(tabWith({ bucket: "archive" })), source)).toBe(
      false,
    );
  });

  it("builds and matches connection and bucket sources", () => {
    const selectionSource = connectionSelectionSourceFromTab(tab);
    const bucketSource = bucketSelectionSourceFromTab(tab);

    expect(connectionDialogSourceFromTab(tab)).toEqual(connectionSource);
    expect(connectionDialogSourceFromTab(tabWith({ connectionId: undefined }))).toBeUndefined();
    expect(selectionSource).toEqual(source);
    expect(connectionSelectionSourceFromTab(undefined)).toBeUndefined();
    expect(connectionSelectionSourceFromTab(tabWith({ connectionId: undefined }))).toEqual({
      tabId: tab.id,
      connectionId: undefined,
      bucket: source.bucket,
      prefix: source.prefix,
    });
    expect(bucketSource).toEqual(source);
    expect(bucketSelectionSourceFromTab(tabWith({ connectionId: undefined }))).toBeUndefined();
    expect(isActiveConnectionDialogSource(tab, connectionSource)).toBe(true);
    expect(isActiveConnectionDialogSource(undefined, connectionSource)).toBe(false);
    expect(isActiveConnectionDialogSourceInState(makeState(tab), connectionSource)).toBe(true);
    expect(isActiveConnectionSelectionSource(tab, selectionSource!)).toBe(true);
    expect(isActiveBucketSelectionSource(tab, bucketSource!)).toBe(true);
    expect(isActiveCopyContextSource(tab, source)).toBe(true);
    expect(isActiveCopyContextSource(tabWith({ bucket: "archive" }), source)).toBe(false);
    expect(isActiveCopyContextSource(tab, connectionSource)).toBe(true);
    expect(isActiveCopyContextSource(tabWith({ connectionId: undefined }), connectionSource)).toBe(
      false,
    );
  });

  it("matches state-level connection selection and tab activation targets", () => {
    const selectionSource = connectionSelectionSourceFromTab(tab)!;
    const connectionShell = tabWith({ bucket: undefined, prefix: "" });
    const otherConnectionId = "connection-2" as ConnectionId;

    expect(
      isConnectionSelectionTargetInState(makeState(connectionShell), selectionSource, connectionId),
    ).toBe(true);
    expect(
      isConnectionSelectionTargetInState(
        { ...makeState(connectionShell), activeTabId: undefined },
        selectionSource,
        connectionId,
      ),
    ).toBe(false);
    expect(
      isConnectionSelectionTargetInState(
        makeState(tabWith({ id: "tab-2" as typeof tab.id, bucket: undefined, prefix: "" })),
        selectionSource,
        connectionId,
      ),
    ).toBe(false);
    expect(
      isConnectionSelectionTargetInState(
        makeState(connectionShell),
        selectionSource,
        otherConnectionId,
      ),
    ).toBe(false);
    expect(isConnectionSelectionTargetInState(makeState(tab), selectionSource, connectionId)).toBe(
      false,
    );
    expect(
      isConnectionSelectionTargetInState(
        makeState(tabWith({ bucket: undefined, prefix: "reports/" })),
        selectionSource,
        connectionId,
      ),
    ).toBe(false);
    expect(isTabActivationTargetInState(makeState(tab), tab)).toBe(true);
    expect(isTabActivationTargetInState(makeState(tabWith({ prefix: "other/" })), tab)).toBe(false);
  });
});

describe("dialogSourceComparisons", () => {
  it.each(dialogIdentityCases)(
    "matches $name dialog identity by source and changed fields",
    ({ differs, matches }) => {
      expect(matches.map((check) => check())).toEqual(matches.map(() => true));
      expect(differs.map((check) => check())).toEqual(differs.map(() => false));
    },
  );
});

describe("dialogValueComparisons", () => {
  it("compares order-sensitive string arrays", () => {
    expect(areStringArraysEqual(["a", "b"], ["a", "b"])).toBe(true);
    expect(areStringArraysEqual(["a", "b"], ["b", "a"])).toBe(false);
    expect(areStringArraysEqual(["a"], ["a", "b"])).toBe(false);
  });

  it("compares unordered string records", () => {
    expect(areStringRecordsEqual({ a: "1", b: "2" }, { b: "2", a: "1" })).toBe(true);
    expect(areStringRecordsEqual({ a: "1" }, { a: "1", b: "2" })).toBe(false);
    expect(areStringRecordsEqual({ a: "1" }, { a: "2" })).toBe(false);
  });

  it("compares browse-tab locations without view-state noise", () => {
    expect(areBrowseTabsSameLocation(tab, { ...tab, filterText: "filtered" })).toBe(true);
    expect(areBrowseTabsSameLocation(tab, { ...tab, prefix: "other/" })).toBe(false);
    expect(areBrowseTabsSameLocation(undefined, tab)).toBe(false);
  });

  it("compares object-row identity fields only", () => {
    expect(areObjectRowsEqual(rows, [{ ...rows[0]!, displayName: "Manifest" }])).toBe(true);
    expect(areObjectRowsEqual(rows, [{ ...rows[0]!, key: "other" }])).toBe(false);
  });

  it("compares persisted metadata dialog values", () => {
    const metadataValues: MetadataDialogValues = {
      contentType: "application/json",
      contentDisposition: "",
      contentEncoding: "",
      cacheControl: "",
      userMetadata: { owner: "ops" },
    };

    expect(areMetadataDialogValuesEqual(metadataValues, { ...metadataValues })).toBe(true);
    expect(
      areMetadataDialogValuesEqual(metadataValues, {
        ...metadataValues,
        userMetadata: { owner: "dev" },
      }),
    ).toBe(false);
  });
});
