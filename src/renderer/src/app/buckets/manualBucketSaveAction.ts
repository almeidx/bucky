import {
  isActiveConnectionDialogSource,
  isActiveConnectionDialogSourceInState,
  userActionErrorMessage,
} from "../../utils/appHelpers.js";
import type {
  ManualBucketActionRunnerOptions,
  ManualBucketActions,
} from "./manualBucketActionTypes.js";
import {
  manualBucketSaveFailedObjectPage,
  manualBucketSavePlan,
  staleManualBucketObjectPage,
} from "./manualBucketState.js";

export function createSaveManualBucketAction({
  api,
  dialog,
  applyConfigSnapshot,
  chooseBucket,
  latestActiveTab,
  latestSnapshot,
  loadBucketsWithVisibleBucket,
  setBucketListNotice,
  setDialog,
  setObjectPage,
}: ManualBucketActionRunnerOptions): ManualBucketActions["saveManualBucket"] {
  function closeStaleManualBucketDialog(): void {
    setDialog({ kind: "none" });
    setBucketListNotice(undefined);
    setObjectPage(staleManualBucketObjectPage);
  }

  return async function saveManualBucket(openAfterSave = false): Promise<void> {
    if (dialog.kind !== "manual-bucket") {
      return;
    }
    const source = dialog.source;
    const connection = latestSnapshot()?.config.connections.find(
      (item) => item.id === source.connectionId,
    );
    if (!connection || !isActiveConnectionDialogSource(latestActiveTab(), source)) {
      closeStaleManualBucketDialog();
      return;
    }
    const savePlan = manualBucketSavePlan(connection, dialog.bucket);
    if (!savePlan) {
      return;
    }
    try {
      if (!savePlan.alreadyPinned) {
        const next = await api.updateConnection({
          id: connection.id,
          pinnedBuckets: savePlan.pinnedBuckets,
        });
        applyConfigSnapshot(next);
        if (!isActiveConnectionDialogSourceInState(next.state, source)) {
          closeStaleManualBucketDialog();
          return;
        }
      }
      await loadBucketsWithVisibleBucket(connection.id, savePlan.bucket, "unverified", { source });
      if (!isActiveConnectionDialogSource(latestActiveTab(), source)) {
        closeStaleManualBucketDialog();
        return;
      }
      setDialog({ kind: "none" });
    } catch (error) {
      const failure = `Manual bucket save failed: ${userActionErrorMessage(error)}`;
      setDialog((current) =>
        current.kind === "manual-bucket" ? { ...current, error: failure } : current,
      );
      setObjectPage((current) => manualBucketSaveFailedObjectPage(current, error));
      return;
    }
    if (openAfterSave) {
      await chooseBucket(savePlan.bucket);
    }
  };
}
