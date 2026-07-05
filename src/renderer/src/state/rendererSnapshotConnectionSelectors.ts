import { useSelector } from "@tanstack/react-store";
import type {
  BrowseTabState,
  ConnectionMetadata,
  RendererSnapshot,
} from "../../../shared/types.js";
import { rendererSnapshotStore } from "./rendererSnapshotStoreCore.js";

const EMPTY_RENDERER_CONNECTIONS: RendererSnapshot["config"]["connections"] = [];
const EMPTY_TABS: RendererSnapshot["state"]["tabs"] = [];

export function useRendererConnections(): RendererSnapshot["config"]["connections"] {
  return useSelector(
    rendererSnapshotStore,
    (state) => state.snapshot?.config.connections ?? EMPTY_RENDERER_CONNECTIONS,
  );
}

export function useRendererActiveTab(): BrowseTabState | undefined {
  return useSelector(rendererSnapshotStore, (state) => activeTabFromSnapshot(state.snapshot));
}

export function useRendererActiveConnection(): ConnectionMetadata | undefined {
  return useSelector(rendererSnapshotStore, (state) => {
    const activeTab = activeTabFromSnapshot(state.snapshot);
    return state.snapshot?.config.connections.find(
      (connection) => connection.id === activeTab?.connectionId,
    );
  });
}

export function useRendererTabs(): RendererSnapshot["state"]["tabs"] {
  return useSelector(rendererSnapshotStore, (state) => state.snapshot?.state.tabs ?? EMPTY_TABS);
}

function activeTabFromSnapshot(snapshot: RendererSnapshot | undefined): BrowseTabState | undefined {
  return snapshot?.state.tabs.find((tab) => tab.id === snapshot.state.activeTabId);
}
