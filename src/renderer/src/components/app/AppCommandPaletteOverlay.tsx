import type { ReactElement } from "react";
import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  ObjectRow,
  RendererSnapshot,
} from "../../../../shared/types.js";
import { buildPaletteActions } from "../../commands/paletteActions.js";
import { useOpeningBucket, useSwitchingConnectionId } from "../../state/appUiStore.js";
import { useBuckets } from "../../state/bucketListStore.js";
import {
  useCommandPaletteOpen,
  useCommandPaletteQuery,
  useCommandPaletteQuerySeeded,
} from "../../state/commandPaletteStore.js";
import { useSelectedObjectRows } from "../../state/objectSelectionStoreSelectors.js";
import {
  useDownloadAttempt,
  useFolderSizeRequestLifecycle,
} from "../../state/requestLifecycleStore.js";
import {
  useRendererActiveTab,
  useRendererImportAvailable,
  useRendererSnapshot,
} from "../../state/rendererSnapshotStore.js";
import { CommandPalette } from "../command/CommandPalette.js";

export interface AppCommandPaletteOverlayProps {
  setQuery(value: string): void;
  onClose(): void;
  onAction(value: string): Promise<void>;
}

export function AppCommandPaletteOverlay({
  onAction,
  onClose,
  setQuery,
}: AppCommandPaletteOverlayProps): ReactElement | null {
  const buckets = useBuckets();
  const open = useCommandPaletteOpen();
  const query = useCommandPaletteQuery();
  const querySeeded = useCommandPaletteQuerySeeded();
  const selectedRows = useSelectedObjectRows();
  const tab = useRendererActiveTab();
  const importAvailable = useRendererImportAvailable();
  const snapshot = useRendererSnapshot();
  const switchingConnectionId = useSwitchingConnectionId();
  const openingBucket = useOpeningBucket();
  const folderSizeLifecycle = useFolderSizeRequestLifecycle();
  const downloadPending = Boolean(useDownloadAttempt());

  if (!open || !snapshot) {
    return null;
  }

  const actions = buildAppShellPaletteActions({
    buckets,
    downloadPending,
    folderSizePrefixRequests: folderSizeLifecycle.folderSizePrefixRequests,
    importAvailable,
    openingBucket:
      openingBucket &&
      tab &&
      openingBucket.tabId === tab.id &&
      openingBucket.connectionId === tab.connectionId
        ? openingBucket.bucket
        : undefined,
    query,
    querySeeded,
    selectedRows,
    snapshot,
    switchingConnectionId,
    tab,
  });

  return (
    <CommandPalette
      actions={actions}
      query={query}
      setQuery={setQuery}
      onClose={onClose}
      onAction={onAction}
    />
  );
}

export interface AppShellPaletteActionsOptions {
  buckets: BucketSummary[];
  downloadPending?: boolean;
  folderSizePrefixRequests?: readonly import("../../state/requestLifecycleStore.js").FolderSizePrefixRequestState[];
  importAvailable: boolean;
  openingBucket?: string;
  query: string;
  querySeeded: boolean;
  selectedRows: ObjectRow[];
  snapshot: RendererSnapshot;
  switchingConnectionId?: ConnectionId;
  tab?: BrowseTabState;
}

function buildAppShellPaletteActions({
  buckets,
  downloadPending,
  folderSizePrefixRequests,
  importAvailable,
  openingBucket,
  query,
  querySeeded,
  selectedRows,
  snapshot,
  switchingConnectionId,
  tab,
}: AppShellPaletteActionsOptions): ReturnType<typeof buildPaletteActions> {
  return buildPaletteActions({
    buckets,
    downloadPending,
    folderSizePrefixRequests,
    includeJumpAction: !querySeeded,
    importAvailable,
    openingBucket,
    query,
    selectedRows,
    snapshot,
    switchingConnectionId,
    tab,
  });
}
