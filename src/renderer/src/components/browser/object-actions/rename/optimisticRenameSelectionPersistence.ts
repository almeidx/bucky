import type { BrowseTabState, RendererSnapshot } from "../../../../../../shared/types.js";
import { userActionErrorMessage } from "../../../../app/state/appErrorState.js";
import { isActiveDialogSource } from "../../../../state/dialogSourceActiveGuards.js";
import { isActiveDialogSourceInState } from "../../../../state/dialogSourceStateGuards.js";
import type { RenameDialogState } from "../../../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import type { OptimisticRenameApi } from "./optimisticRenameActionTypes.js";
import {
  patchTabSelectionInState,
  type OptimisticRenameSelectionPatch,
} from "./optimisticRenameSelectionState.js";

interface OptimisticRenameSelectionPersistenceOptions {
  api: OptimisticRenameApi;
  applySnapshot(next: RendererSnapshot): void;
  latestActiveTab(): BrowseTabState | undefined;
  latestSnapshot(): RendererSnapshot | undefined;
  renameDialog: RenameDialogState;
  selectionPatch: OptimisticRenameSelectionPatch;
  setObjectPage(update: ObjectPageUpdater): void;
  tab: BrowseTabState;
}

export async function persistOptimisticRenameSelection({
  api,
  applySnapshot,
  latestActiveTab,
  latestSnapshot,
  renameDialog,
  selectionPatch,
  setObjectPage,
  tab,
}: OptimisticRenameSelectionPersistenceOptions): Promise<boolean> {
  applyTabSelectionPatch({ applySnapshot, latestSnapshot, patch: selectionPatch, tabId: tab.id });
  try {
    const state = await api.updateTab({ ...tab, ...selectionPatch });
    const activeSource = isActiveDialogSource(latestActiveTab(), renameDialog.source);
    if (activeSource && isActiveDialogSourceInState(state, renameDialog.source)) {
      const currentSnapshot = latestSnapshot();
      if (currentSnapshot) {
        applySnapshot({ ...currentSnapshot, state });
      }
    }
    return activeSource;
  } catch (error) {
    const activeSource = isActiveDialogSource(latestActiveTab(), renameDialog.source);
    if (activeSource) {
      setObjectPage((current) => ({
        ...current,
        status: `Rename queued, but selection cleanup failed: ${userActionErrorMessage(error)}`,
      }));
    }
    return activeSource;
  }
}

function applyTabSelectionPatch({
  applySnapshot,
  latestSnapshot,
  patch,
  tabId,
}: {
  applySnapshot(next: RendererSnapshot): void;
  latestSnapshot(): RendererSnapshot | undefined;
  patch: OptimisticRenameSelectionPatch;
  tabId: BrowseTabState["id"];
}): void {
  const currentSnapshot = latestSnapshot();
  if (!currentSnapshot) {
    return;
  }
  applySnapshot({
    ...currentSnapshot,
    state: patchTabSelectionInState(currentSnapshot.state, tabId, patch),
  });
}
