import { createObjectKey } from "../../../../../../shared/modelCreateObject.js";
import type {
  BrowseTabState,
  CreateObjectKind,
  CreateObjectRequest,
  ObjectRow,
} from "../../../../../../shared/types.js";
import type { BuckyApi } from "../../../../../../preload/api.js";
import { userActionErrorMessage } from "../../../../app/state/appErrorState.js";
import { isActiveDialogSource } from "../../../../state/dialogSourceActiveGuards.js";
import { isSameDialogSource } from "../../../../state/dialogSourceBaseComparisons.js";
import { dialogSourceFromTab } from "../../../../state/dialogSourceFactories.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type { DialogState, DialogStateUpdater } from "../../../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../../../state/objectPageStore.js";

export type ObjectCreationApi = Pick<BuckyApi, "createObject">;

export interface ObjectCreationActions {
  openCreateObjectDialog(kind: CreateObjectKind, source?: DialogSource): void;
  confirmCreateObject(): Promise<void>;
}

export interface ObjectCreationActionRunnerOptions {
  activeTab?: BrowseTabState;
  api: ObjectCreationApi;
  closeContextMenus(): void;
  latestActiveTab(): BrowseTabState | undefined;
  latestDialog(): DialogState;
  page: ObjectPageState;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createObjectCreationActionRunner({
  activeTab,
  api,
  closeContextMenus,
  latestActiveTab,
  latestDialog,
  page,
  setDialog,
  setObjectPage,
}: ObjectCreationActionRunnerOptions): ObjectCreationActions {
  function openCreateObjectDialog(kind: CreateObjectKind, source = dialogSourceFromTab(activeTab)) {
    if (!source) {
      return;
    }
    closeContextMenus();
    setDialog({ kind: "create-object", objectKind: kind, name: "", source });
  }

  async function confirmCreateObject(): Promise<void> {
    const dialog = latestDialog();
    if (dialog.kind !== "create-object") {
      return;
    }
    if (!isActiveDialogSource(latestActiveTab(), dialog.source)) {
      closeStaleCreationDialog(dialog, setDialog, setObjectPage);
      return;
    }
    let key: string;
    try {
      key = createObjectKey(dialog.source.prefix, dialog.name, dialog.objectKind);
    } catch (error) {
      applyCreationFailure(dialog, userActionErrorMessage(error), setDialog, setObjectPage);
      return;
    }
    if (page.rows.some((row) => row.key === key)) {
      applyCreationFailure(dialog, existingNameMessage(dialog), setDialog, setObjectPage);
      return;
    }

    const request: CreateObjectRequest = {
      connectionId: dialog.source.connectionId,
      bucket: dialog.source.bucket,
      prefix: dialog.source.prefix,
      name: dialog.name,
      kind: dialog.objectKind,
      conflictPolicy: "cancel",
    };
    try {
      const row = await api.createObject(request);
      if (!isActiveDialogSource(latestActiveTab(), dialog.source)) {
        closeMatchingCreationDialog(dialog, setDialog);
        return;
      }
      applyCreatedRow(dialog, row, setObjectPage);
      closeMatchingCreationDialog(dialog, setDialog);
    } catch (error) {
      if (!isActiveDialogSource(latestActiveTab(), dialog.source)) {
        closeMatchingCreationDialog(dialog, setDialog);
        return;
      }
      applyCreationFailure(dialog, userActionErrorMessage(error), setDialog, setObjectPage);
    }
  }

  return { confirmCreateObject, openCreateObjectDialog };
}

function applyCreatedRow(
  dialog: Extract<DialogState, { kind: "create-object" }>,
  row: ObjectRow,
  setObjectPage: ObjectCreationActionRunnerOptions["setObjectPage"],
): void {
  const label = dialog.objectKind === "folder" ? "folder" : "file";
  setObjectPage((current) => ({
    ...current,
    rows: current.rows.some((currentRow) => currentRow.key === row.key)
      ? current.rows
      : [...current.rows, row],
    status: `Created ${label} “${dialog.name}”.`,
  }));
}

function applyCreationFailure(
  dialog: Extract<DialogState, { kind: "create-object" }>,
  message: string,
  setDialog: ObjectCreationActionRunnerOptions["setDialog"],
  setObjectPage: ObjectCreationActionRunnerOptions["setObjectPage"],
): void {
  setDialog((current) =>
    isSameCreationDialog(current, dialog) ? { ...current, error: message } : current,
  );
  setObjectPage((current) => ({ ...current, status: message }));
}

function closeMatchingCreationDialog(
  dialog: Extract<DialogState, { kind: "create-object" }>,
  setDialog: ObjectCreationActionRunnerOptions["setDialog"],
): void {
  setDialog((current) => (isSameCreationDialog(current, dialog) ? { kind: "none" } : current));
}

function isSameCreationDialog(
  current: DialogState,
  expected: Extract<DialogState, { kind: "create-object" }>,
): current is Extract<DialogState, { kind: "create-object" }> {
  return (
    current.kind === "create-object" &&
    isSameDialogSource(current.source, expected.source) &&
    current.objectKind === expected.objectKind &&
    current.name === expected.name
  );
}

function closeStaleCreationDialog(
  dialog: Extract<DialogState, { kind: "create-object" }>,
  setDialog: ObjectCreationActionRunnerOptions["setDialog"],
  setObjectPage: ObjectCreationActionRunnerOptions["setObjectPage"],
): void {
  closeMatchingCreationDialog(dialog, setDialog);
  setObjectPage((current) => ({
    ...current,
    status: "Creation location changed. Open the action again in the current folder.",
  }));
}

function existingNameMessage(dialog: Extract<DialogState, { kind: "create-object" }>): string {
  return `A ${dialog.objectKind === "folder" ? "folder" : "file"} named “${dialog.name}” already exists in this location.`;
}
