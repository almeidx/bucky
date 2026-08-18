import type { RendererSnapshot } from "../../../../shared/types.js";
import type { ConnectionSelectionSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogStore.js";
import {
  isActiveConnectionSelectionSource,
  userActionErrorMessage,
} from "../../utils/appHelpers.js";
import { clearActiveConnectionSelection } from "./connectionRemovalActiveCleanupActions.js";
import type { ConnectionRemovalActionRunnerOptions } from "./connectionRemovalActionTypes.js";
import { connectionRemovalFollowUp } from "./connectionRemovalFollowUpState.js";
import {
  connectionRemovalFailedStatus,
  STALE_CONNECTION_REMOVAL_STATUS,
} from "./connectionRemovalStatusState.js";

type RemovalDialog = Extract<DialogState, { kind: "confirm-remove-connection" }>;

export function createConfirmRemoveConnectionAction(
  options: ConnectionRemovalActionRunnerOptions,
): () => Promise<void> {
  const {
    api,
    dialog,
    applyConfigSnapshot,
    latestActiveTab,
    latestSnapshot,
    selectConnection,
    setDialog,
    setObjectPage,
  } = options;

  return async function confirmRemoveConnection(): Promise<void> {
    if (dialog.kind !== "confirm-remove-connection") {
      return;
    }
    const connection = dialog.connection;
    if (!isCurrentRemovalTarget(latestSnapshot(), dialog)) {
      closeStaleRemoval(options, dialog);
      return;
    }
    setDialog((current) =>
      isSameRemovalDialog(current, dialog) ? { ...current, error: undefined } : current,
    );

    let next: RendererSnapshot;
    try {
      next = await api.removeConnection(connection.id);
    } catch (error) {
      const failure = userActionErrorMessage(error);
      setDialog((current) =>
        isSameRemovalDialog(current, dialog) ? { ...current, error: failure } : current,
      );
      return;
    }

    const followUp = connectionRemovalFollowUp({
      activeTab: latestActiveTab(),
      connections: next.config.connections,
      removedConnectionId: connection.id,
      source: dialog.source,
    });
    applyConfigSnapshot(next);
    if (followUp.kind === "leave-current") {
      closeMatchingRemoval(setDialog, dialog);
      return;
    }
    if (followUp.kind === "select-fallback") {
      try {
        await selectConnection(followUp.connectionId);
      } catch (error) {
        if (isRemovalSourceActive(dialog.source, latestActiveTab())) {
          const failure = connectionRemovalFailedStatus(error);
          setObjectPage((current) => ({
            ...current,
            status: failure,
          }));
        }
      } finally {
        closeMatchingRemoval(setDialog, dialog);
      }
      return;
    }

    try {
      await clearActiveConnectionSelection(options);
    } finally {
      closeMatchingRemoval(setDialog, dialog);
    }
  };
}

function isCurrentRemovalTarget(
  snapshot: RendererSnapshot | undefined,
  dialog: RemovalDialog,
): boolean {
  if (!snapshot) {
    return true;
  }
  const current = snapshot.config.connections.find(
    (connection) => connection.id === dialog.connection.id,
  );
  return current?.updatedAt === dialog.connection.updatedAt;
}

function closeStaleRemoval(
  options: ConnectionRemovalActionRunnerOptions,
  dialog: RemovalDialog,
): void {
  let closed = false;
  options.setDialog((current) => {
    if (!isSameRemovalDialog(current, dialog)) {
      return current;
    }
    closed = true;
    return { kind: "none" };
  });
  if (closed && isRemovalSourceActive(dialog.source, options.latestActiveTab())) {
    options.setObjectPage((current) => ({
      ...current,
      status: STALE_CONNECTION_REMOVAL_STATUS,
    }));
  }
}

function closeMatchingRemoval(
  setDialog: ConnectionRemovalActionRunnerOptions["setDialog"],
  dialog: RemovalDialog,
): void {
  setDialog((current) => (isSameRemovalDialog(current, dialog) ? { kind: "none" } : current));
}

function isSameRemovalDialog(current: DialogState, expected: RemovalDialog): boolean {
  return (
    current.kind === "confirm-remove-connection" &&
    current.confirmationId === expected.confirmationId &&
    current.connection.id === expected.connection.id &&
    areRemovalSourcesEqual(current.source, expected.source)
  );
}

function areRemovalSourcesEqual(
  current: ConnectionSelectionSource | undefined,
  expected: ConnectionSelectionSource | undefined,
): boolean {
  return (
    current?.tabId === expected?.tabId &&
    current?.connectionId === expected?.connectionId &&
    current?.bucket === expected?.bucket &&
    current?.prefix === expected?.prefix
  );
}

function isRemovalSourceActive(
  source: ConnectionSelectionSource | undefined,
  activeTab: Parameters<typeof isActiveConnectionSelectionSource>[0],
): boolean {
  return !source || isActiveConnectionSelectionSource(activeTab, source);
}
