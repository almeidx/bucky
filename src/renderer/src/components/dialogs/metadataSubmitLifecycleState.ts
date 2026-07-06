import type { BrowseTabState } from "../../../../shared/types.js";
import {
  isActiveDialogSource,
  isSameMetadataDialog,
  userActionErrorMessage,
} from "../../utils/appHelpers.js";
import type { DialogState, MetadataDialogState } from "../../state/dialogStore.js";

export const METADATA_SUBMIT_STALE_STATUS =
  "Metadata rewrite selection changed. Select the object again to rewrite metadata.";

export function isMetadataSubmitStale(
  dialog: MetadataDialogState,
  activeTab: BrowseTabState | undefined,
): boolean {
  return !isActiveDialogSource(activeTab, dialog.source);
}

export function closeStaleMetadataSubmitDialog(
  current: DialogState,
  dialog: MetadataDialogState,
): DialogState {
  return isSameMetadataDialog(current, dialog) ? { kind: "none" } : current;
}

export function closeCompletedMetadataSubmitDialog(
  current: DialogState,
  dialog: MetadataDialogState,
): DialogState {
  return isSameMetadataDialog(current, dialog) ? { kind: "none" } : current;
}

export function metadataSubmitFailureStatus(error: unknown): string {
  return `Metadata rewrite start failed: ${userActionErrorMessage(error)}`;
}
