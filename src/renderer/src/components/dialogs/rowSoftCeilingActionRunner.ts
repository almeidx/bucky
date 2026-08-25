import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  isRowSoftCeilingReached as isRowSoftCeilingReachedState,
  rowSoftCeilingConfirmValue,
  rowSoftCeilingDialogState,
  rowSoftCeilingSaveFailureStatus,
  rowSoftCeilingSavedStatus,
} from "./rowSoftCeilingState.js";

export type RowSoftCeilingApi = Pick<BuckyApi, "setRowSoftCeiling">;

export interface RowSoftCeilingActions {
  confirmRowSoftCeiling(): Promise<void>;
  isRowSoftCeilingReached(loadedCount: number, isTruncated: boolean, ceiling?: number): boolean;
  openRowSoftCeilingDialog(loadedCount: number, ceiling?: number): void;
}

export interface RowSoftCeilingActionRunnerOptions {
  api: RowSoftCeilingApi;
  latestDialog(): DialogState;
  latestRowSoftCeiling(): number | undefined;
  applyRowSoftCeilingSnapshot(next: RendererSnapshot): void;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createRowSoftCeilingActions({
  api,
  latestDialog,
  latestRowSoftCeiling,
  applyRowSoftCeilingSnapshot,
  setDialog,
  setObjectPage,
}: RowSoftCeilingActionRunnerOptions): RowSoftCeilingActions {
  function isRowSoftCeilingReached(
    loadedCount: number,
    isTruncated: boolean,
    ceiling = latestRowSoftCeiling() ?? Number.POSITIVE_INFINITY,
  ): boolean {
    return isRowSoftCeilingReachedState(loadedCount, isTruncated, ceiling);
  }

  function openRowSoftCeilingDialog(
    loadedCount: number,
    ceiling = latestRowSoftCeiling() ?? loadedCount,
  ): void {
    setDialog(rowSoftCeilingDialogState(loadedCount, ceiling));
  }

  async function confirmRowSoftCeiling(): Promise<void> {
    const nextCeiling = rowSoftCeilingConfirmValue(latestDialog());
    if (nextCeiling === undefined) {
      return;
    }
    setDialog((current) =>
      current.kind === "row-ceiling" ? { ...current, error: undefined } : current,
    );
    let next: RendererSnapshot;
    try {
      next = await api.setRowSoftCeiling(nextCeiling);
    } catch (error) {
      const failure = rowSoftCeilingSaveFailureStatus(error);
      setDialog((current) =>
        current.kind === "row-ceiling" ? { ...current, error: failure } : current,
      );
      return;
    }
    applyRowSoftCeilingSnapshot(next);
    setDialog({ kind: "none" });
    setObjectPage((current) => ({
      ...current,
      continuationMessage: undefined,
      continuationStatus: undefined,
      status: rowSoftCeilingSavedStatus(nextCeiling),
    }));
  }

  return {
    confirmRowSoftCeiling,
    isRowSoftCeilingReached,
    openRowSoftCeilingDialog,
  };
}
