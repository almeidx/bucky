import { clearActiveConnectionSelection } from "./connectionRemovalActiveCleanupActions.js";
import type { ConnectionRemovalActionRunnerOptions } from "./connectionRemovalActionTypes.js";
import { connectionRemovalFollowUp } from "./connectionRemovalFollowUpState.js";
import { connectionRemovalFailedStatus } from "./connectionRemovalStatusState.js";

export function createConfirmRemoveConnectionAction(
  options: ConnectionRemovalActionRunnerOptions,
): () => Promise<void> {
  const {
    api,
    dialog,
    applyConfigSnapshot,
    latestActiveTab,
    selectConnection,
    setDialog,
    setObjectPage,
  } = options;

  return async function confirmRemoveConnection(): Promise<void> {
    if (dialog.kind !== "confirm-remove-connection") {
      return;
    }
    const connection = dialog.connection;
    try {
      const next = await api.removeConnection(connection.id);
      const followUp = connectionRemovalFollowUp({
        activeTab: latestActiveTab(),
        connections: next.config.connections,
        removedConnectionId: connection.id,
        source: dialog.source,
      });
      applyConfigSnapshot(next);
      setDialog({ kind: "none" });
      if (followUp.kind === "leave-current") {
        return;
      }
      if (followUp.kind === "select-fallback") {
        await selectConnection(followUp.connectionId);
        return;
      }
      await clearActiveConnectionSelection(options);
    } catch (error) {
      const failure = connectionRemovalFailedStatus(error);
      setObjectPage((current) => ({
        ...current,
        status: failure,
      }));
      setDialog((current) =>
        current.kind === "confirm-remove-connection" ? { ...current, error: failure } : current,
      );
    }
  };
}
