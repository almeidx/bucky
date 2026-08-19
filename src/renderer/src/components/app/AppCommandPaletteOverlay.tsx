import type { ReactElement } from "react";
import { useBuckets } from "../../state/bucketListStore.js";
import { useOpeningBucket, useSwitchingConnectionId } from "../../state/appUiStore.js";
import {
  useCommandPaletteOpen,
  useCommandPaletteQuery,
  useCommandPaletteQuerySeeded,
} from "../../state/commandPaletteStore.js";
import {
  useRendererActiveTab,
  useRendererImportAvailable,
  useRendererSnapshot,
} from "../../state/rendererSnapshotStore.js";
import { useSelectedObjectRows } from "../../state/objectSelectionStoreSelectors.js";
import { CommandPalette } from "../command/CommandPalette.js";
import { buildAppShellPaletteActions } from "./appShellPalettePropSection.js";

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
