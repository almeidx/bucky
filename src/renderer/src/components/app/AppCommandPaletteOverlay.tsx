import { type ReactElement } from "react";
import {
  type BrowseTabState,
  type BucketSummary,
  type ConnectionId,
  type ObjectRow,
  type RendererSnapshot,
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

  if (!open || !snapshot) {
    return null;
  }

  const actions = buildAppShellPaletteActions({
    buckets,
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
  importAvailable: boolean;
  openingBucket?: string;
  query: string;
  querySeeded: boolean;
  selectedRows: ObjectRow[];
  snapshot: RendererSnapshot;
  switchingConnectionId?: ConnectionId;
  tab?: BrowseTabState;
}

export function buildAppShellPaletteActions({
  buckets,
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
