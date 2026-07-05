import type { BuckyApi } from "../../../../preload/api.js";
import { metadataRewriteRestoreWarning } from "../../../../shared/model.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { DialogState, MetadataDialogState } from "../../state/dialogStore.js";
import {
  metadataDialogHasChanges,
  metadataDialogHasDuplicateUserMetadata,
  metadataDialogHasInvalidUserMetadata,
} from "./metadataRewriteValidationState.js";
import { metadataValuesFromDialog } from "./metadataRewriteValues.js";
import { isMetadataSubmitStale } from "./metadataSubmitLifecycleState.js";

export {
  closeCompletedMetadataSubmitDialog,
  closeStaleMetadataSubmitDialog,
  isMetadataSubmitStale,
  METADATA_SUBMIT_STALE_STATUS,
  metadataSubmitFailureStatus,
} from "./metadataSubmitLifecycleState.js";

export type MetadataSubmitRequest = Parameters<BuckyApi["startMetadataRewrite"]>[0];

export type MetadataSubmitPlan =
  | { kind: "noop" }
  | { kind: "stale"; dialog: MetadataDialogState }
  | { kind: "submit"; dialog: MetadataDialogState; request: MetadataSubmitRequest };

export function planMetadataSubmit(
  dialog: DialogState,
  activeTab: BrowseTabState | undefined,
): MetadataSubmitPlan {
  if (dialog.kind !== "metadata") {
    return { kind: "noop" };
  }
  if (isMetadataSubmitStale(dialog, activeTab)) {
    return { kind: "stale", dialog };
  }
  if (
    metadataRewriteRestoreWarning(dialog.storageClass) ||
    metadataDialogHasInvalidUserMetadata(dialog) ||
    metadataDialogHasDuplicateUserMetadata(dialog) ||
    !metadataDialogHasChanges(dialog)
  ) {
    return { kind: "noop" };
  }
  const metadata = metadataValuesFromDialog(dialog);
  return {
    kind: "submit",
    dialog,
    request: {
      connectionId: dialog.source.connectionId,
      bucket: dialog.source.bucket,
      key: dialog.key,
      ...(dialog.storageClass ? { storageClass: dialog.storageClass } : {}),
      contentType: metadata.contentType,
      contentDisposition: metadata.contentDisposition,
      contentEncoding: metadata.contentEncoding,
      cacheControl: metadata.cacheControl,
      userMetadata: metadata.userMetadata,
    },
  };
}
