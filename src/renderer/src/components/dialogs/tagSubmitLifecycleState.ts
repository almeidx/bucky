import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { isSameTagsDialog } from "../../state/dialogObjectComparisons.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogStore.js";
import type { BrowseTabState } from "../../../../shared/types.js";

export const TAG_SUBMIT_STALE_STATUS =
  "Tag edit selection changed. Select the object again to edit tags.";

export interface TagSubmitIdentity {
  key: string;
  source: DialogSource;
  tags: string;
}

export function isTagSubmitStale(
  source: DialogSource,
  activeTab: BrowseTabState | undefined,
): boolean {
  return !isActiveDialogSource(activeTab, source);
}

export function closeStaleTagSubmitDialog(
  current: DialogState,
  identity: TagSubmitIdentity,
): DialogState {
  return isSameTagsDialog(current, identity.source, identity.key, identity.tags)
    ? { kind: "none" }
    : current;
}

export function closeCompletedTagSubmitDialog(
  current: DialogState,
  identity: TagSubmitIdentity,
): DialogState {
  return isSameTagsDialog(current, identity.source, identity.key, identity.tags)
    ? { kind: "none" }
    : current;
}

export function tagSubmitFailureStatus(error: unknown): string {
  return `Tag edit start failed: ${userActionErrorMessage(error)}`;
}
