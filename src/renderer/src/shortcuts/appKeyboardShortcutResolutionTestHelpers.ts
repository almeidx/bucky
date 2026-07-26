import type { BrowseTabState, ConnectionId, ObjectRow, TabId } from "../../../shared/types.js";
import type { shouldHandleObjectSelectionShortcut } from "./appKeyboardShortcutResolution.js";

export const shortcutResolutionConnectionId = "connection-1" as ConnectionId;
export const shortcutResolutionTabId = "tab-1" as TabId;

export const shortcutResolutionPrefixRow: ObjectRow = {
  displayName: "logs",
  id: "prefix:logs/",
  key: "logs/",
  type: "prefix",
};

export const shortcutResolutionObjectRow: ObjectRow = {
  displayName: "manifest.json",
  id: "object:manifest.json",
  key: "manifest.json",
  type: "object",
};

export const shortcutResolutionKeyboardRow: ObjectRow = {
  displayName: "README.md",
  id: "object:README.md",
  key: "README.md",
  type: "object",
};

export function shortcutResolutionTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    bucket: "example-backups",
    connectionId: shortcutResolutionConnectionId,
    filterText: "",
    id: shortcutResolutionTabId,
    loaded: true,
    prefix: "",
    selectedKeys: [],
    ...patch,
  };
}

type ObjectSelectionShortcutContext = Parameters<typeof shouldHandleObjectSelectionShortcut>[0];

export function shortcutResolutionContext(
  patch: Partial<ObjectSelectionShortcutContext> = {},
): ObjectSelectionShortcutContext {
  return {
    bucketContextMenuOpen: false,
    contextMenuOpen: false,
    diagnosticsOpen: false,
    dialogOpen: false,
    paletteOpen: false,
    previewOverlayOpen: false,
    target: document.createElement("div"),
    ...patch,
  };
}
