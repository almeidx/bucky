import type { BrowseTabState, RendererSnapshot } from "../../../../../../shared/types.js";
import { userActionErrorMessage } from "../../../../app/state/appErrorState.js";
import { isActiveDialogSource } from "../../../../state/dialogSourceActiveGuards.js";
import { isActiveDialogSourceInState } from "../../../../state/dialogSourceStateGuards.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type { ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import type { OptimisticDeleteApi } from "./optimisticDeleteActionTypes.js";
import { applyTabSelectionPatch, type TabSelectionPatch } from "../tabSelectionPatch.js";

interface PersistOptimisticDeleteSelectionOptions {
  api: OptimisticDeleteApi;
  applySnapshot(next: RendererSnapshot): void;
  latestActiveTab(): BrowseTabState | undefined;
  latestSnapshot(): RendererSnapshot | undefined;
  selectionPatch: TabSelectionPatch;
  setObjectPage(update: ObjectPageUpdater): void;
  source: DialogSource;
  tab: BrowseTabState;
}

export async function persistOptimisticDeleteSelection({
  api,
  applySnapshot,
  latestActiveTab,
  latestSnapshot,
  selectionPatch,
  setObjectPage,
  source,
  tab,
}: PersistOptimisticDeleteSelectionOptions): Promise<void> {
  applyTabSelectionPatch({ applySnapshot, latestSnapshot, patch: selectionPatch, tabId: tab.id });
  try {
    const state = await api.updateTab({ ...tab, ...selectionPatch });
    if (
      isActiveDialogSource(latestActiveTab(), source) &&
      isActiveDialogSourceInState(state, source)
    ) {
      const currentSnapshot = latestSnapshot();
      if (currentSnapshot) {
        applySnapshot({ ...currentSnapshot, state });
      }
    }
  } catch (error) {
    if (isActiveDialogSource(latestActiveTab(), source)) {
      setObjectPage((current) => ({
        ...current,
        status: `Delete queued, but selection cleanup failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }
}
