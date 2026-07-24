import type { BrowseTabState, ObjectRow } from "../../../shared/types.js";

export type CopySelectionKind = "key" | "uri";

export type AppKeyboardShortcutCommand =
  | { command: "clear-selected-rows" }
  | { command: "request-delete" }
  | { command: "open-single-object-rename" }
  | { command: "preview-object"; key: string }
  | { command: "focus-path-input" }
  | { command: "focus-filter-input" }
  | { command: "refresh-prefix"; tab: BrowseTabState }
  | { command: "close-active-tab" }
  | { command: "toggle-inspector" }
  | { command: "request-download" }
  | { command: "request-upload" }
  | { command: "copy-selection"; kind: CopySelectionKind }
  | { command: "select-all-loaded" };

export interface AppKeyboardShortcutCommandPlan {
  commands: readonly AppKeyboardShortcutCommand[];
  preventDefault: boolean;
}

export interface AppKeyboardShortcutCommandPlanEvent {
  ctrlKey: boolean;
  key: string;
  metaKey: boolean;
  shiftKey: boolean;
  target: EventTarget | null;
}

export interface AppKeyboardShortcutCommandPlanOptions {
  activeTab?: BrowseTabState;
  bucketContextMenuOpen: boolean;
  contextMenuOpen: boolean;
  dialogOpen: boolean;
  event: AppKeyboardShortcutCommandPlanEvent;
  keyboardRowIndex?: number;
  objectContextHasKeyboardFocus: boolean;
  paletteOpen: boolean;
  previewOverlayOpen: boolean;
  selectedRows: readonly ObjectRow[];
  tableHasKeyboardFocus: boolean;
  visibleRows: readonly ObjectRow[];
}
