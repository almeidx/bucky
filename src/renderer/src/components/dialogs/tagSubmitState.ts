import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { isSameTagsDialog } from "../../state/dialogObjectComparisons.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogStore.js";
import { parseKeyValueLines } from "./keyValueDialogState.js";
import { tagDialogHasChanges, tagDialogWarnings } from "./tagDialogState.js";

export const TAG_SUBMIT_STALE_STATUS =
  "Tag edit selection changed. Select the object again to edit tags.";

export interface TagSubmitIdentity {
  key: string;
  original: Record<string, string>;
  source: DialogSource;
  tags: string;
}

export type TagSubmitRequest = Parameters<BuckyApi["startTagEdit"]>[0];

export type TagSubmitPlan =
  | { kind: "noop" }
  | { kind: "stale"; identity: TagSubmitIdentity }
  | { kind: "submit"; identity: TagSubmitIdentity; request: TagSubmitRequest };

export function planTagSubmit(
  dialog: DialogState,
  activeTab: BrowseTabState | undefined,
): TagSubmitPlan {
  if (dialog.kind !== "tags") {
    return { kind: "noop" };
  }
  const identity: TagSubmitIdentity = {
    source: dialog.source,
    key: dialog.key,
    tags: dialog.tags,
    original: dialog.original,
  };
  if (isTagSubmitStale(identity.source, activeTab)) {
    return { kind: "stale", identity };
  }
  if (
    tagDialogWarnings(dialog.tags).length > 0 ||
    !tagDialogHasChanges(dialog.tags, dialog.original)
  ) {
    return { kind: "noop" };
  }
  return {
    kind: "submit",
    identity,
    request: {
      connectionId: identity.source.connectionId,
      bucket: identity.source.bucket,
      key: identity.key,
      tags: parseKeyValueLines(identity.tags),
    },
  };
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
  return isSameTagsDialog(current, identity.source, identity.key, identity.tags, identity.original)
    ? { kind: "none" }
    : current;
}

export function closeCompletedTagSubmitDialog(
  current: DialogState,
  identity: TagSubmitIdentity,
): DialogState {
  return isSameTagsDialog(current, identity.source, identity.key, identity.tags, identity.original)
    ? { kind: "none" }
    : current;
}

export function tagSubmitFailureStatus(error: unknown): string {
  return `Tag edit start failed: ${userActionErrorMessage(error)}`;
}
