import { vi } from "vitest";
import type { BuckyApi } from "../../../preload/api.js";
import type { OperationId } from "../../../shared/types.js";

export function makeOperationApiMocks(): Pick<
  BuckyApi,
  | "startDownload"
  | "startUpload"
  | "startDelete"
  | "startRename"
  | "startTagEdit"
  | "startMetadataRewrite"
  | "cancelTransfer"
  | "retryTransfer"
  | "exportOperationReport"
  | "cancelOperation"
  | "retryOperation"
  | "chooseDirectory"
  | "chooseSavePath"
  | "chooseUploadPaths"
  | "droppedFilePaths"
  | "localPathExists"
  | "revealPath"
  | "openPath"
> {
  return {
    startDownload: vi.fn<BuckyApi["startDownload"]>(),
    startUpload: vi.fn<BuckyApi["startUpload"]>(),
    startDelete: vi.fn<BuckyApi["startDelete"]>(),
    startRename: vi.fn<BuckyApi["startRename"]>(),
    startTagEdit: vi.fn<BuckyApi["startTagEdit"]>(),
    startMetadataRewrite: vi.fn<BuckyApi["startMetadataRewrite"]>(),
    cancelTransfer: vi.fn<BuckyApi["cancelTransfer"]>(),
    retryTransfer: vi.fn<BuckyApi["retryTransfer"]>(async () => ({
      id: "op_retry" as OperationId,
      kind: "download",
      status: "queued",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
      summary: "Retry queued.",
      itemCount: 0,
      succeeded: 0,
      failed: 0,
      canceled: 0,
      details: [],
    })),
    exportOperationReport: vi.fn<BuckyApi["exportOperationReport"]>(async () => undefined),
    cancelOperation: vi.fn<BuckyApi["cancelOperation"]>(),
    retryOperation: vi.fn<BuckyApi["retryOperation"]>(async () => ({
      id: "op_retry_operation" as OperationId,
      kind: "rename",
      status: "queued",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
      summary: "Retry queued.",
      itemCount: 0,
      succeeded: 0,
      failed: 0,
      canceled: 0,
      details: [],
    })),
    chooseDirectory: vi.fn<BuckyApi["chooseDirectory"]>(async () => "/tmp/bucky-downloads"),
    chooseSavePath: vi.fn<BuckyApi["chooseSavePath"]>(
      async () => "/tmp/bucky-downloads/custom-manifest.json",
    ),
    chooseUploadPaths: vi.fn<BuckyApi["chooseUploadPaths"]>(async () => [
      { path: "/tmp/bucky-uploads/manifest.json", kind: "file" },
    ]),
    droppedFilePaths: vi.fn<BuckyApi["droppedFilePaths"]>(async (files) =>
      files.map((file) => ({ path: file.name, kind: "file" })),
    ),
    localPathExists: vi.fn<BuckyApi["localPathExists"]>(async () => false),
    revealPath: vi.fn<BuckyApi["revealPath"]>(),
    openPath: vi.fn<BuckyApi["openPath"]>(),
  };
}
