import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";
import { parseKeyValueLines } from "./keyValueDialogState.js";
import { tagDialogWarnings } from "./tagDialogState.js";
import { isTagSubmitStale, type TagSubmitIdentity } from "./tagSubmitLifecycleState.js";

export {
  closeCompletedTagSubmitDialog,
  closeStaleTagSubmitDialog,
  isTagSubmitStale,
  TAG_SUBMIT_STALE_STATUS,
  tagSubmitFailureStatus,
} from "./tagSubmitLifecycleState.js";
export type { TagSubmitIdentity } from "./tagSubmitLifecycleState.js";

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
  };
  if (isTagSubmitStale(identity.source, activeTab)) {
    return { kind: "stale", identity };
  }
  if (tagDialogWarnings(dialog.tags).length > 0) {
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
