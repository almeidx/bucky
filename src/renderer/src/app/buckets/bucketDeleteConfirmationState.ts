import type {
  BrowseTabState,
  BucketSummary,
  RendererSnapshot,
  UpdateConnectionInput,
} from "../../../../shared/types.js";
import { isActiveConnectionDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { isLocalPinnedBucketRemoval } from "../../components/dialogs/dialogHelpers.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogStore.js";
import { pinnedBucketRemovalRequest } from "./bucketDeletePinnedState.js";

export type BucketDeleteConfirmationPlan =
  | { kind: "noop" }
  | { kind: "stale"; bucket: BucketSummary; source: ConnectionDialogSource }
  | {
      kind: "delete-provider";
      bucket: BucketSummary;
      removePinnedBucket: false;
      source: ConnectionDialogSource;
    }
  | {
      kind: "remove-pinned";
      bucket: BucketSummary;
      removePinnedBucket: true;
      source: ConnectionDialogSource;
      update: UpdateConnectionInput;
    };

export function confirmDeleteBucketDialog(
  bucket: BucketSummary,
  source: ConnectionDialogSource,
): DialogState {
  return { kind: "confirm-delete-bucket", bucket, source, typed: "" };
}

export function planBucketDeleteConfirmation(
  dialog: DialogState,
  activeTab: BrowseTabState | undefined,
  snapshot: RendererSnapshot | undefined,
): BucketDeleteConfirmationPlan {
  if (dialog.kind !== "confirm-delete-bucket" || dialog.typed !== dialog.bucket.name) {
    return { kind: "noop" };
  }
  const { bucket, source } = dialog;
  if (!isActiveConnectionDialogSource(activeTab, source)) {
    return { kind: "stale", bucket, source };
  }
  if (isLocalPinnedBucketRemoval(bucket)) {
    const update = pinnedBucketRemovalRequest(snapshot, source, bucket.name);
    if (!update) {
      return { kind: "stale", bucket, source };
    }
    return { kind: "remove-pinned", bucket, source, removePinnedBucket: true, update };
  }
  return { kind: "delete-provider", bucket, source, removePinnedBucket: false };
}
