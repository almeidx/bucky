import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  RendererSnapshot,
  TabId,
} from "../../../../shared/types.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogStore.js";

export const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
export const source: ConnectionDialogSource = { tabId, connectionId };

export function deleteDialog(
  overrides: Partial<Extract<DialogState, { kind: "confirm-delete-bucket" }>> = {},
) {
  return {
    kind: "confirm-delete-bucket",
    bucket: bucket(),
    source,
    typed: "example-backups",
    ...overrides,
  } satisfies DialogState;
}

export function bucket(overrides: Partial<BucketSummary> = {}): BucketSummary {
  return {
    name: "example-backups",
    status: "verified",
    manuallyPinned: false,
    ...overrides,
  };
}

export function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "configs/",
    filterText: "json",
    selectedKeys: ["configs/manifest.json"],
    selectedRowIds: ["object:configs/manifest.json"],
    loaded: true,
    ...overrides,
  };
}

export function snapshot(pinnedBuckets: string[]): RendererSnapshot {
  return {
    config: {
      connections: [
        {
          id: connectionId,
          pinnedBuckets,
        },
      ],
    },
    state: {
      tabs: [tab()],
      activeTabId: tabId,
    },
  } as RendererSnapshot;
}
