import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createRowSoftCeilingActions,
  type RowSoftCeilingActions,
  type RowSoftCeilingActionRunnerOptions,
} from "./rowSoftCeilingActionRunner.js";

type RowSoftCeilingActionsOptions = RowSoftCeilingActionRunnerOptions & {
  dialog: DialogState;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
};

export type { RowSoftCeilingActions } from "./rowSoftCeilingActionRunner.js";

export function useRowSoftCeilingActions({
  api,
  dialog,
  rowSoftCeiling,
  applyRowSoftCeilingSnapshot,
  setDialog,
  setObjectPage,
}: RowSoftCeilingActionsOptions): RowSoftCeilingActions {
  return createRowSoftCeilingActions({
    api,
    dialog,
    rowSoftCeiling,
    applyRowSoftCeilingSnapshot,
    setDialog,
    setObjectPage,
  });
}
