import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  closeCompletedTagSubmitDialog,
  closeStaleTagSubmitDialog,
  isTagSubmitStale,
  planTagSubmit,
  TAG_SUBMIT_STALE_STATUS,
  tagSubmitFailureStatus,
  type TagSubmitIdentity,
} from "./objectDetailSubmitState.js";

export type TagSubmitApi = Pick<BuckyApi, "startTagEdit">;

export interface TagActions {
  confirmTags(): Promise<void>;
}

export interface TagActionRunnerOptions {
  api: TagSubmitApi;
  latestActiveTab(): BrowseTabState | undefined;
  latestDialog(): DialogState;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createTagActions({
  api,
  latestActiveTab,
  latestDialog,
  setDialog,
  setObjectPage,
}: TagActionRunnerOptions): TagActions {
  async function confirmTags(): Promise<void> {
    const plan = planTagSubmit(latestDialog(), latestActiveTab());
    if (plan.kind === "noop") {
      return;
    }
    if (plan.kind === "stale") {
      closeStaleTagsDialog(plan.identity);
      return;
    }
    try {
      await api.startTagEdit(plan.request);
      setDialog((current) => closeCompletedTagSubmitDialog(current, plan.identity));
    } catch (error) {
      if (closeStaleTagsDialog(plan.identity)) {
        return;
      }
      const failure = tagSubmitFailureStatus(error);
      setDialog((current) => (current.kind === "tags" ? { ...current, error: failure } : current));
      setObjectPage((current) => ({
        ...current,
        status: failure,
      }));
    }
  }

  function closeStaleTagsDialog(identity: TagSubmitIdentity): boolean {
    if (!isTagSubmitStale(identity.source, latestActiveTab())) {
      return false;
    }
    setDialog((current) => closeStaleTagSubmitDialog(current, identity));
    setObjectPage((current) => ({
      ...current,
      status: TAG_SUBMIT_STALE_STATUS,
    }));
    return true;
  }

  return { confirmTags };
}
