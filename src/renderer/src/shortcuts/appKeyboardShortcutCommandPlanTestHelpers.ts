import type { BrowseTabState, ConnectionId, ObjectRow, TabId } from "../../../shared/types.js";
import {
  type AppKeyboardShortcutCommandPlanEvent,
  resolveAppKeyboardShortcutCommands,
} from "./appKeyboardShortcutCommandPlan.js";

export const connectionId = "connection-1" as ConnectionId;
export const tabId = "tab-1" as TabId;

export const objectRow: ObjectRow = {
  displayName: "manifest.json",
  id: "object:manifest.json",
  key: "manifest.json",
  type: "object",
};

export const prefixRow: ObjectRow = {
  displayName: "configs",
  id: "prefix:configs/",
  key: "configs/",
  type: "prefix",
};

export const keyboardRow: ObjectRow = {
  displayName: "README.md",
  id: "object:README.md",
  key: "README.md",
  type: "object",
};

export type ShortcutOptions = Parameters<typeof resolveAppKeyboardShortcutCommands>[0];
export type ShortcutPlan = ReturnType<typeof resolveAppKeyboardShortcutCommands>;

export function makeTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    bucket: "example-backups",
    connectionId,
    filterText: "",
    id: tabId,
    loaded: true,
    prefix: "",
    selectedKeys: [],
    ...patch,
  };
}

export function keyEvent(
  key: string,
  patch: Partial<AppKeyboardShortcutCommandPlanEvent> = {},
): AppKeyboardShortcutCommandPlanEvent {
  return {
    altKey: false,
    ctrlKey: false,
    key,
    metaKey: false,
    shiftKey: false,
    target: document.createElement("div"),
    ...patch,
  };
}

export function resolveShortcutPlan(patch: Partial<ShortcutOptions> = {}) {
  return resolveAppKeyboardShortcutCommands(shortcutOptions(patch));
}

function shortcutOptions(patch: Partial<ShortcutOptions> = {}): ShortcutOptions {
  return {
    bucketContextMenuOpen: false,
    contextMenuOpen: false,
    diagnosticsOpen: false,
    dialogOpen: false,
    event: keyEvent("Escape"),
    objectContextHasKeyboardFocus: true,
    paletteOpen: false,
    previewOverlayOpen: false,
    selectedRows: [],
    tableHasKeyboardFocus: false,
    transientSurfaceElementOpen: false,
    visibleRows: [],
    ...patch,
  };
}
