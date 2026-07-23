import { describe, expect, it, vi } from "vitest";
import type { HeadObjectDetails } from "../../../../../shared/types.js";
import {
  type InspectorPanelActionsOptions,
  useInspectorPanelActions,
} from "./useInspectorPanelActions.js";

describe("useInspectorPanelActions", () => {
  it("dispatches inspector-key actions when inspector details are loaded", () => {
    const options = inspectorOptions({ inspector: objectDetails });
    const actions = useInspectorPanelActions(options);

    actions.onMetadata();
    actions.onCopyRawKey();
    actions.onCopyS3Uri();
    actions.onPresign();
    actions.onPreview();
    actions.onRetryDetails(objectDetails.key);
    actions.onTags();

    expect(options.openMetadataDialog).toHaveBeenCalledWith(objectDetails.key);
    expect(options.copyInspectorRawKey).toHaveBeenCalledTimes(1);
    expect(options.copyInspectorS3Uri).toHaveBeenCalledTimes(1);
    expect(options.openPresignDialog).toHaveBeenCalledWith(objectDetails.key);
    expect(options.previewObject).toHaveBeenCalledWith(objectDetails.key);
    expect(options.loadInspector).toHaveBeenCalledWith(objectDetails.key);
    expect(options.openTagsDialog).toHaveBeenCalledWith(objectDetails.key);
  });

  it("skips inspector-key actions without loaded inspector details", () => {
    const options = inspectorOptions();
    const actions = useInspectorPanelActions(options);

    actions.onMetadata();
    actions.onPresign();
    actions.onPreview();
    actions.onTags();

    expect(options.openMetadataDialog).not.toHaveBeenCalled();
    expect(options.openPresignDialog).not.toHaveBeenCalled();
    expect(options.previewObject).not.toHaveBeenCalled();
    expect(options.openTagsDialog).not.toHaveBeenCalled();
  });

  it("guards inspector-specific copy actions without loaded details", () => {
    const options = inspectorOptions();
    const actions = useInspectorPanelActions(options);

    actions.onCopyRawKey();
    actions.onCopyS3Uri();

    expect(options.copyInspectorRawKey).not.toHaveBeenCalled();
    expect(options.copyInspectorS3Uri).not.toHaveBeenCalled();
  });

  it("dispatches selection copy, transfer, rename, and delete actions", () => {
    const options = inspectorOptions();
    const actions = useInspectorPanelActions(options);

    actions.onCopyBucket();
    actions.onCopyKeys();
    actions.onCopyUris();
    actions.onDelete();
    actions.onDownload();
    actions.onRename();

    expect(options.copyBucketName).toHaveBeenCalledTimes(1);
    expect(options.copySelection).toHaveBeenNthCalledWith(1, "key");
    expect(options.copySelection).toHaveBeenNthCalledWith(2, "uri");
    expect(options.requestDelete).toHaveBeenCalledTimes(1);
    expect(options.requestDownload).toHaveBeenCalledTimes(1);
    expect(options.openRenameDialog).toHaveBeenCalledTimes(1);
  });
});

function inspectorOptions({
  inspector,
}: {
  inspector?: HeadObjectDetails;
} = {}): InspectorPanelActionsOptions {
  return {
    inspector,
    copyBucketName: vi.fn<() => void>(),
    copyInspectorRawKey: vi.fn<() => void>(),
    copyInspectorS3Uri: vi.fn<() => void>(),
    copySelection: vi.fn<(kind: "key" | "uri") => void>(),
    loadInspector: vi.fn<(key: string) => void>(),
    openMetadataDialog: vi.fn<(key: string) => void>(),
    openPresignDialog: vi.fn<(key: string) => void>(),
    openRenameDialog: vi.fn<() => void>(),
    openTagsDialog: vi.fn<(key: string) => void>(),
    previewObject: vi.fn<(key: string) => void>(),
    requestDelete: vi.fn<() => void>(),
    requestDownload: vi.fn<() => void>(),
  };
}

const objectDetails: HeadObjectDetails = {
  bucket: "example-backups",
  key: "docs/report.txt",
  escapedKey: "docs/report.txt",
  s3Uri: "s3://example-backups/docs/report.txt",
  metadata: {},
};
