import { PROVIDER_TEMPLATES } from "../shared/providerTemplates.js";
import { createObjectKey } from "../shared/modelCreateObject.js";
import { makeObjectRow } from "../shared/modelObjectRows.js";
import type { LocalUploadEntry, NormalizedError } from "../shared/types.js";
import type { BuckyApi } from "./api.js";
import {
  makeBuckets,
  makeDirectJumpResult,
  makeHeadObjectDetails,
  makeListPrefixResult,
  makePresignResult,
  makePreviewResult,
} from "./e2eMockObjectFixtures.js";
import { createE2eMockStartupSnapshot } from "./e2eMockStartup.js";
import {
  delayE2eImport,
  makeE2eImportCandidates,
  makeE2eImportedConnectionInput,
} from "./e2eMockImportFixtures.js";
import { createE2eMockStore } from "./e2eMockStore.js";

export function createE2eMockApi(snapshotReady: Promise<void> = Promise.resolve()): BuckyApi {
  const store = createE2eMockStore();
  const snapshot = createE2eMockStartupSnapshot(() => store.currentSnapshot());
  const objectKeys = new Set(["configs/", "database/", "volumes/", "manifest.json", "README.md"]);
  const importCandidates = makeE2eImportCandidates();
  let importScanFailureRaised = false;
  let deleteBucketFailureRaised = false;
  let regionMismatchFailureRaised = false;
  let regionSaveFailureRaised = false;
  let directJumpRegionMismatchFailureRaised = false;

  return {
    snapshot: async () => {
      await snapshotReady;
      return snapshot();
    },
    providers: async () => PROVIDER_TEMPLATES,
    capabilities: async () => store.capabilities(),
    createConnection: async (input) => store.createConnection(input),
    updateConnection: async (input) => store.updateConnection(input),
    removeConnection: async (id) => store.removeConnection(id),
    importCandidates: async () => {
      await delayE2eImport("scan");
      if (process.env.BUCKY_E2E_IMPORT_SCAN_FAILURE_ONCE === "1" && !importScanFailureRaised) {
        importScanFailureRaised = true;
        throw new Error("The profile file could not be read.");
      }
      return importCandidates;
    },
    importConnection: async (candidateId, acceptedHttpWarning, acceptPlaintextStorage) => {
      await delayE2eImport("submit");
      const candidate = importCandidates.find((item) => item.id === candidateId);
      if (!candidate) {
        if (process.env.BUCKY_E2E_IMPORT_PROFILES !== "1") {
          return store.currentSnapshot();
        }
        throw new Error("Selected import source has no readable secret material.");
      }
      return store.createConnection(
        makeE2eImportedConnectionInput(
          candidate,
          acceptedHttpWarning ?? false,
          acceptPlaintextStorage ?? false,
          store.capabilities().keyringAvailable,
        ),
      );
    },
    testConnection: async () => ({
      ok: true,
      checkedAt: "2026-06-06T00:00:00.000Z",
      message: "Connected.",
    }),
    listBuckets: async () => makeBuckets(),
    deleteBucket: async () => {
      await delayE2eDeleteBucket();
      if (process.env.BUCKY_E2E_DELETE_BUCKET_FAILURE_ONCE === "1" && !deleteBucketFailureRaised) {
        deleteBucketFailureRaised = true;
        throw {
          category: "precondition-failed",
          title: "Bucket not empty",
          message: "BucketNotEmpty: the provider found retained S3 data.",
          hint: "Remove all objects, object versions, and delete markers, then retry.",
        } satisfies NormalizedError;
      }
    },
    rememberBucketRegion: async (rememberedConnectionId, bucket, region) => {
      await delayE2eRegionAdoption();
      if (process.env.BUCKY_E2E_REGION_SAVE_FAILURE_ONCE === "1" && !regionSaveFailureRaised) {
        regionSaveFailureRaised = true;
        throw new Error("Config store unavailable.");
      }
      return store.rememberBucketRegion(rememberedConnectionId, bucket, region);
    },
    bucketVersioning: async () => undefined,
    listPrefix: async (input) => {
      await delaySessionRestoreRequest();
      if (process.env.BUCKY_E2E_REGION_MISMATCH_ONCE === "1" && !regionMismatchFailureRaised) {
        regionMismatchFailureRaised = true;
        throw {
          category: "region-mismatch",
          title: "Bucket region mismatch",
          message: "The bucket appears to live in a different region.",
          hint: "Use the detected bucket region, then retry.",
          correctRegion: process.env.BUCKY_E2E_DETECTED_REGION ?? "eu-west-1",
        } satisfies NormalizedError;
      }
      if (process.env.BUCKY_E2E_LARGE_LIST === "paged" && input.continuationToken) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      return makeListPrefixResult(input);
    },
    createObject: async (request) => {
      const key = createObjectKey(request.prefix, request.name, request.kind);
      if (objectKeys.has(key)) {
        throw {
          category: "precondition-failed",
          title: "Name already exists",
          message: `A ${request.kind === "folder" ? "folder" : "file"} named “${request.name}” already exists in this location.`,
          hint: "Choose a different name. The existing object was not changed.",
        } satisfies NormalizedError;
      }
      objectKeys.add(key);
      return makeObjectRow({
        key,
        prefix: request.prefix,
        type: request.kind === "folder" ? "prefix" : "object",
        size: 0,
        contentType: request.kind === "text-file" ? "text/plain; charset=utf-8" : undefined,
      });
    },
    cancelListPrefixRequest: async () => undefined,
    calculateFolderSize: async (input) => ({
      bucket: input.bucket,
      prefix: input.prefix,
      objectCount: 3,
      totalBytes: 12_345,
    }),
    directJump: async () => {
      if (
        process.env.BUCKY_E2E_DIRECT_JUMP_REGION_MISMATCH_ONCE === "1" &&
        !directJumpRegionMismatchFailureRaised
      ) {
        directJumpRegionMismatchFailureRaised = true;
        throw {
          category: "region-mismatch",
          title: "Bucket region mismatch",
          message: "The bucket appears to live in a different region.",
          hint: "Use the detected bucket region, then retry.",
          correctRegion: process.env.BUCKY_E2E_DETECTED_REGION ?? "eu-west-1",
        } satisfies NormalizedError;
      }
      return makeDirectJumpResult();
    },
    headObject: async (_headConnectionId, bucket, key) => makeHeadObjectDetails(bucket, key),
    preview: async (request) => makePreviewResult(request),
    cancelPreviewRequest: async () => undefined,
    presign: async () => makePresignResult(),
    startDownload: async () => store.pushReport("download", "Download queued."),
    startUpload: async () => store.pushReport("upload", "Upload queued."),
    startDelete: async () => store.pushReport("delete", "Delete queued."),
    startRename: async (_connectionId, plan) =>
      store.pushReport(
        plan.operation === "copy" ? "copy" : "rename",
        `${plan.operation === "copy" ? "Copy" : "Rename"} queued.`,
      ),
    startTagEdit: async () => store.pushReport("tag-edit", "Tag update queued."),
    startMetadataRewrite: async () =>
      store.pushReport("metadata-rewrite", "Metadata rewrite queued."),
    cancelTransfer: async () => undefined,
    retryTransfer: async () => store.pushReport("download", "Retry queued."),
    cancelOperation: async () => undefined,
    retryOperation: async () => store.pushReport("rename", "Retry queued."),
    exportOperationReport: async () => undefined,
    setDownloadPreferences: async (directory, alwaysAsk) =>
      store.setDownloadPreferences(directory, alwaysAsk),
    setRowSoftCeiling: async (ceiling) => store.setRowSoftCeiling(ceiling),
    setVerboseLogging: async (verbose) => store.setVerboseLogging(verbose),
    chooseDirectory: async () => "/tmp/bucky-e2e-downloads",
    chooseSavePath: async () => "/tmp/bucky-e2e-downloads/manifest.json",
    chooseUploadPaths: async () => [
      { path: "/tmp/bucky-e2e-uploads/manifest.json", kind: "file" },
      { path: "/tmp/bucky-e2e-uploads/site", kind: "directory" },
    ],
    droppedFilePaths: async (files, items = []) => {
      const entries = new Map<string, LocalUploadEntry>(
        files.map((file) => [file.name, { path: file.name, kind: "file" as const }]),
      );
      items.forEach((item) => {
        if (item.kind === "file") {
          const file = item.getAsFile();
          if (file) {
            const entry = (
              item as DataTransferItem & { webkitGetAsEntry?(): { isDirectory?: boolean } }
            ).webkitGetAsEntry?.();
            const explicitKind = (
              item as DataTransferItem & { buckyE2eUploadKind?: LocalUploadEntry["kind"] }
            ).buckyE2eUploadKind;
            entries.set(file.name, {
              path: file.name,
              kind:
                explicitKind === "directory" || entry?.isDirectory === true ? "directory" : "file",
            });
          }
        }
      });
      return Array.from(entries.values());
    },
    localPathExists: async () => false,
    revealPath: async () => undefined,
    openPath: async () => undefined,
    updateTab: async (tab) => store.updateTab(tab),
    closeTab: async (closedTabId) => store.closeTab(closedTabId),
    setLayout: async (layout) => store.setLayout(layout),
    setNativeMenuState: () => undefined,
    onTransfersChanged: (callback) => store.onTransfersChanged(callback),
    onReportsChanged: (callback) => store.onReportsChanged(callback),
    onSnapshotChanged: (callback) => store.onSnapshotChanged(callback),
    onNativeMenuCommand: () => () => undefined,
  };
}

async function delaySessionRestoreRequest(): Promise<void> {
  const delayMs = Number.parseInt(process.env.BUCKY_E2E_RESTORE_DELAY_MS ?? "", 10);
  if (Number.isFinite(delayMs) && delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
}

async function delayE2eDeleteBucket(): Promise<void> {
  const delayMs = Number.parseInt(process.env.BUCKY_E2E_DELETE_BUCKET_DELAY_MS ?? "", 10);
  if (Number.isFinite(delayMs) && delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
}

async function delayE2eRegionAdoption(): Promise<void> {
  const delayMs = Number.parseInt(process.env.BUCKY_E2E_REGION_SAVE_DELAY_MS ?? "", 10);
  if (Number.isFinite(delayMs) && delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
}
