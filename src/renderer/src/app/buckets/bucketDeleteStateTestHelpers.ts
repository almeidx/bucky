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
export const tabId = "tab-1" as TabId;
export const source: ConnectionDialogSource = {
  tabId,
  connectionId,
};

export const activeTab: BrowseTabState = {
  bucket: "example-backups",
  connectionId,
  filterText: "json",
  historyBack: [{ connectionId, bucket: "example-backups", prefix: "archive/" }],
  historyForward: [{ connectionId, bucket: "example-backups", prefix: "tmp/" }],
  id: tabId,
  loaded: true,
  prefix: "reports/",
  selectedKeys: ["reports/manifest.json"],
  selectedRowIds: ["object:reports/manifest.json"],
  sort: { column: "size", direction: "desc", complete: true },
};

export function deleteDialog(
  overrides: Partial<Extract<DialogState, { kind: "confirm-delete-bucket" }>> = {},
): Extract<DialogState, { kind: "confirm-delete-bucket" }> {
  return {
    kind: "confirm-delete-bucket",
    bucket: bucket(),
    source,
    typed: "example-backups",
    ...overrides,
  };
}

export function bucket(overrides: Partial<BucketSummary> = {}): BucketSummary {
  return {
    name: "example-backups",
    status: "verified",
    manuallyPinned: false,
    ...overrides,
  };
}

export function snapshot(
  pinnedBuckets: string[] = ["example-backups", "missing-archive"],
): RendererSnapshot {
  return {
    config: {
      connections: [
        {
          id: connectionId,
          pinnedBuckets,
        },
      ],
    },
  } as RendererSnapshot;
}
