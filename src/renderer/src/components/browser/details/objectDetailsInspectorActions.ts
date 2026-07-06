import type { BrowseTabState } from "../../../../../shared/types.js";
import type { LoadObjectDetailsForLocation } from "./objectDetailsTypes.js";

export interface ObjectDetailsInspectorActions {
  loadInspector(key: string, includeTags?: boolean): Promise<void>;
}

interface ObjectDetailsInspectorActionsOptions {
  activeTab?: BrowseTabState;
  loadObjectDetailsForLocation: LoadObjectDetailsForLocation;
}

export function createObjectDetailsInspectorActions({
  activeTab,
  loadObjectDetailsForLocation,
}: ObjectDetailsInspectorActionsOptions): ObjectDetailsInspectorActions {
  async function loadInspector(key: string, includeTags = false): Promise<void> {
    const tab = activeTab;
    if (!tab?.connectionId || !tab.bucket) {
      return;
    }
    await loadObjectDetailsForLocation(tab.connectionId, tab.bucket, key, includeTags);
  }

  return { loadInspector };
}
