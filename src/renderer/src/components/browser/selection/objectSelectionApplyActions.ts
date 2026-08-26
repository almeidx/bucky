import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { selectedRowIdsForTab } from "../../../app/state/appCollectionState.js";
import { isActiveConnectionSelectionSource } from "../../../state/dialogSourceActiveGuards.js";
import { connectionSelectionSourceFromTab } from "../../../state/dialogSourceFactories.js";
import { selectedRowsForIds, selectionPatchForRowIds } from "./objectSelectionState.js";
import type {
  ObjectSelectionActions,
  ObjectSelectionActionRunnerOptions,
} from "./objectSelectionActionTypes.js";

export interface ObjectSelectionApplyActionOptions {
  cleanupActions: ObjectSelectionActionRunnerOptions["cleanupActions"];
  latestActiveTab: ObjectSelectionActionRunnerOptions["latestActiveTab"];
  latestRows: ObjectSelectionActionRunnerOptions["latestRows"];
  loadInspector: ObjectSelectionActionRunnerOptions["loadInspector"];
  mutationCoordinator: NonNullable<ObjectSelectionActionRunnerOptions["mutationCoordinator"]>;
  updateViewState: ObjectSelectionActionRunnerOptions["updateViewState"];
}

export interface ObjectSelectionApplyActions extends Pick<
  ObjectSelectionActions,
  "applySelectedRows" | "applySelectedRowsByIds"
> {
  currentSelectionRowIds(tab: BrowseTabState, rows: ObjectRow[]): string[];
  persistSelectedRowIds(
    rowIds: string[],
    failureLabel: string,
  ): Promise<{ isLatest: boolean; updated: boolean }>;
}

export function createObjectSelectionApplyActions({
  cleanupActions,
  latestActiveTab,
  latestRows,
  loadInspector,
  mutationCoordinator,
  updateViewState,
}: ObjectSelectionApplyActionOptions): ObjectSelectionApplyActions {
  function applySelectionEffects(rowIds: string[], rows: ObjectRow[]): void {
    const selectedRows = selectedRowsForIds(rows, rowIds);
    const singleSelection = selectedRows.length === 1 ? selectedRows[0] : undefined;
    if (singleSelection && singleSelection.type !== "prefix") {
      void loadInspector(singleSelection.key);
    } else {
      cleanupActions.clearInspectorDetails();
      cleanupActions.clearPreview();
    }
  }

  function currentSelectionRowIds(tab: BrowseTabState, rows: ObjectRow[]): string[] {
    if (
      mutationCoordinator.selectionIntent &&
      isActiveConnectionSelectionSource(tab, mutationCoordinator.selectionIntent.source)
    ) {
      return [...mutationCoordinator.selectionIntent.rowIds];
    }
    return selectedRowIdsForTab(tab, rows);
  }

  function persistSelectedRowIds(
    rowIds: string[],
    failureLabel: string,
  ): Promise<{ isLatest: boolean; updated: boolean }> {
    const source = connectionSelectionSourceFromTab(latestActiveTab());
    if (!source) {
      return Promise.resolve({ isLatest: false, updated: false });
    }
    const rows = latestRows();
    const patch = selectionPatchForRowIds(rows, rowIds);
    const nextSelection = selectedRowsForIds(rows, patch.selectedRowIds);
    mutationCoordinator.selectionIntentVersion += 1;
    const version = mutationCoordinator.selectionIntentVersion;
    mutationCoordinator.selectionIntent = { rowIds: patch.selectedRowIds, source, version };

    const mutation = mutationCoordinator.mutationQueue.then(async () => {
      if (!isActiveConnectionSelectionSource(latestActiveTab(), source)) {
        settleSelectionIntent(version);
        return { isLatest: false, updated: false };
      }
      const updated = await updateViewState(patch, failureLabel);
      const isLatest = mutationCoordinator.selectionIntent?.version === version;
      if (!updated) {
        if (
          isLatest &&
          mutationCoordinator.committedSelection &&
          !mutationCoordinator.committedSelection.effectsApplied &&
          isActiveConnectionSelectionSource(
            latestActiveTab(),
            mutationCoordinator.committedSelection.source,
          )
        ) {
          applySelectionEffects(mutationCoordinator.committedSelection.rowIds, latestRows());
          mutationCoordinator.committedSelection.effectsApplied = true;
        }
        settleSelectionIntent(version);
        return { isLatest, updated: false };
      }
      mutationCoordinator.committedSelection = {
        effectsApplied: isLatest,
        rowIds: nextSelection.map((row) => row.id),
        source,
      };
      if (isLatest) {
        applySelectionEffects(mutationCoordinator.committedSelection.rowIds, rows);
      }
      settleSelectionIntent(version);
      return { isLatest, updated: true };
    });
    mutationCoordinator.mutationQueue = mutation.then(
      () => undefined,
      () => undefined,
    );
    return mutation;
  }

  function settleSelectionIntent(version: number): void {
    if (mutationCoordinator.selectionIntent?.version === version) {
      mutationCoordinator.selectionIntent = undefined;
    }
  }

  function applySelectedRowsByIds(rowIds: string[]): Promise<boolean> {
    return persistSelectedRowIds(rowIds, "Selection update failed").then(({ updated }) => updated);
  }

  async function applySelectedRows(selectedRows: ObjectRow[]): Promise<boolean> {
    return applySelectedRowsByIds(selectedRows.map((row) => row.id));
  }

  return {
    applySelectedRows,
    applySelectedRowsByIds,
    currentSelectionRowIds,
    persistSelectedRowIds,
  };
}
