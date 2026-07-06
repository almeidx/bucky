import type { BrowseTabState, ConnectionId, RendererSnapshot } from "../../../../shared/types.js";
import { isActiveConnectionSelectionSource } from "../../utils/appHelpers.js";
import type { ConnectionSelectionSource } from "../../state/dialogSources.js";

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
