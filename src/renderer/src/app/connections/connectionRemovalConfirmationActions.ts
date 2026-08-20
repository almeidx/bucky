import type { BrowseTabState, ConnectionId, RendererSnapshot } from "../../../../shared/types.js";
import type { ConnectionSelectionSource } from "../../state/dialogSources.js";
import { isActiveConnectionSelectionSource } from "../../state/dialogSourceActiveGuards.js";
import type { ConnectionRemovalActionRunnerOptions } from "./connectionRemovalActionTypes.js";
import { clearActiveConnectionSelection } from "./connectionRemovalActiveCleanupActions.js";
import { connectionRemovalFailedStatus } from "./connectionRemovalStatusState.js";

export function createConfirmRemoveConnectionAction(
  options: ConnectionRemovalActionRunnerOptions,
): () => Promise<void> {
  const {
    api,
    applyConfigSnapshot,
    latestActiveTab,
    latestDialog,
    selectConnection,
    setDialog,
    setObjectPage,
  } = options;

  return async function confirmRemoveConnection(): Promise<void> {
    const dialog = latestDialog();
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

export type ConnectionRemovalFollowUp =
  | { kind: "leave-current" }
  | { kind: "select-fallback"; connectionId: ConnectionId }
  | { kind: "clear-active" };

export interface ConnectionRemovalFollowUpInput {
  activeTab?: BrowseTabState;
  connections: RendererSnapshot["config"]["connections"];
  removedConnectionId: ConnectionId;
  source?: ConnectionSelectionSource;
}

export function connectionRemovalFollowUp({
  activeTab,
  connections,
  removedConnectionId,
  source,
}: ConnectionRemovalFollowUpInput): ConnectionRemovalFollowUp {
  const shouldReplaceActiveConnection = source
    ? source.connectionId === removedConnectionId &&
      isActiveConnectionSelectionSource(activeTab, source)
    : activeTab?.connectionId === removedConnectionId;
  if (!shouldReplaceActiveConnection) {
    return { kind: "leave-current" };
  }
  const fallbackConnection = connections[0];
  return fallbackConnection
    ? { kind: "select-fallback", connectionId: fallbackConnection.id }
    : { kind: "clear-active" };
}
