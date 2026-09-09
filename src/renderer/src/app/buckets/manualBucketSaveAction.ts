import { userActionErrorMessage } from "../state/appErrorState.js";
import { isActiveConnectionDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { isActiveConnectionDialogSourceInState } from "../../state/dialogSourceStateGuards.js";
import type {
  ManualBucketActionRunnerOptions,
  ManualBucketActions,
} from "./manualBucketActionTypes.js";
import {
  manualBucketSaveFailedObjectPage,
  manualBucketSavePlan,
  manualBucketSavedObjectPage,
  staleManualBucketObjectPage,
} from "./manualBucketState.js";

export function createSaveManualBucketAction({
  api,
  latestDialog,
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
    focusAfterManualBucketDialogClose("opener");
    setBucketListNotice(undefined);
    setObjectPage(staleManualBucketObjectPage);
  }

  return async function saveManualBucket(openAfterSave = false): Promise<void> {
    const dialog = latestDialog();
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
    } catch (error) {
      const failure = `Manual bucket save failed: ${userActionErrorMessage(error)}`;
      setDialog((current) =>
        current.kind === "manual-bucket" ? { ...current, error: failure } : current,
      );
      setObjectPage((current) => manualBucketSaveFailedObjectPage(current, error));
      return;
    }
    if (openAfterSave) {
      try {
        await chooseBucket(savePlan.bucket);
      } finally {
        setDialog({ kind: "none" });
        focusAfterManualBucketDialogClose("workspace");
      }
    } else {
      setObjectPage((current) => manualBucketSavedObjectPage(current, savePlan.bucket));
      setDialog({ kind: "none" });
      focusAfterManualBucketDialogClose("opener");
    }
  };
}

type ManualBucketCloseFocusTarget = "opener" | "workspace";
const MANUAL_BUCKET_FOCUS_MAX_FRAMES = 120;
const MANUAL_BUCKET_FOCUS_SETTLED_FRAMES = 8;

function focusAfterManualBucketDialogClose(target: ManualBucketCloseFocusTarget): void {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return;
  }
  const focusTarget = resolveManualBucketCloseFocusTarget(target);
  if (!focusTarget) {
    return;
  }

  const restoreFocus = (attempt = 0, settledFrames = 0): void => {
    window.requestAnimationFrame(() => {
      // A pending restoration belongs to this workspace, even if another one
      // mounts before the dialog's focus handoff has settled.
      if (!focusTarget.isConnected) {
        return;
      }
      const dialogOpen = document.querySelector("[data-slot='dialog-content']");
      if (!dialogOpen) {
        if (document.activeElement !== focusTarget) {
          focusTarget.focus({ preventScroll: true });
        }
        const nextSettledFrames = document.activeElement === focusTarget ? settledFrames + 1 : 0;
        if (nextSettledFrames >= MANUAL_BUCKET_FOCUS_SETTLED_FRAMES) {
          return;
        }
        if (attempt < MANUAL_BUCKET_FOCUS_MAX_FRAMES) {
          restoreFocus(attempt + 1, nextSettledFrames);
        }
        return;
      }
      if (attempt < MANUAL_BUCKET_FOCUS_MAX_FRAMES) {
        restoreFocus(attempt + 1);
      }
    });
  };

  restoreFocus();
}

function resolveManualBucketCloseFocusTarget(
  target: ManualBucketCloseFocusTarget,
): HTMLElement | null {
  if (target === "workspace") {
    return (
      document.querySelector<HTMLElement>("[aria-label='Object list']") ??
      document.querySelector<HTMLElement>("#workspace-path") ??
      document.querySelector<HTMLElement>("[data-slot='sidebar-trigger']")
    );
  }
  return (
    document.querySelector<HTMLElement>("[data-manual-bucket-dialog-opener]") ??
    document.querySelector<HTMLElement>("[data-slot='sidebar-trigger']")
  );
}
