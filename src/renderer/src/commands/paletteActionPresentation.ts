import type { PaletteAction } from "./paletteActionTypes.js";
import type { ThemeMode } from "../state/themeModeStore.js";

export const PALETTE_ACTION_GROUPS = [
  "Workspace",
  "Connections",
  "View",
  "Objects",
  "Selection",
  "Locations",
] as const;

export type PaletteActionGroup = (typeof PALETTE_ACTION_GROUPS)[number];

const CONNECTION_ACTIONS = new Set([
  "new-connection",
  "edit-active-connection",
  "test-active-connection",
  "add-manual-bucket",
  "refresh-buckets",
  "import-connections",
]);
const VIEW_ACTIONS = new Set([
  "toggle-inspector",
  "toggle-transfers",
  "theme-system",
  "theme-light",
  "theme-dark",
  "open-diagnostics",
  "close-diagnostics",
]);
const OBJECT_ACTIONS = new Set(["select-all", "upload"]);
const SELECTION_ACTIONS = new Set([
  "download",
  "download-options",
  "copy-key",
  "copy-uri",
  "copy-selection",
  "delete-selection",
  "rename-selection",
  "preview-object",
  "edit-tags",
  "edit-metadata",
  "presign-object",
]);
const ACTION_DESCRIPTIONS: Readonly<Record<string, string>> = {
  "add-manual-bucket": "Pin a bucket that is not returned by the provider.",
  "close-diagnostics": "Return to the workspace from diagnostics.",
  "close-tab": "Close the active workspace tab.",
  "copy-key": "Copy the selected object keys to the clipboard.",
  "copy-selection": "Copy the selected items to another prefix.",
  "copy-uri": "Copy S3 URIs for the selected items.",
  "delete-selection": "Review and delete the selected items.",
  download: "Download the selected items with saved preferences.",
  "download-options": "Choose download location and conflict behavior.",
  "edit-active-connection": "Update settings for the active connection.",
  "edit-metadata": "Rewrite metadata for the selected object.",
  "edit-tags": "Update tags for the selected object.",
  "focus-path": "Move focus to the path and S3 URI field.",
  "import-connections": "Review connections discovered on this device.",
  "new-connection": "Add and configure a storage connection.",
  "new-tab": "Open a new workspace tab.",
  "open-diagnostics": "Inspect application logs and troubleshooting details.",
  "presign-object": "Create a temporary shareable URL for the selected object.",
  "preview-object": "Open a preview of the selected object.",
  refresh: "Reload the active bucket or connection.",
  "refresh-buckets": "Reload buckets for the active connection.",
  "rename-selection": "Rename or move the selected items.",
  "select-all": "Select every loaded item in the active prefix.",
  "test-active-connection": "Check access to the active connection.",
  "theme-dark": "Always use dark appearance.",
  "theme-light": "Always use light appearance.",
  "theme-system": "Match your operating system appearance.",
  "toggle-inspector": "Show or hide details for the current selection.",
  "toggle-transfers": "Show or hide transfer activity.",
  upload: "Choose files or folders to upload to this prefix.",
};
const ACTION_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  "close-diagnostics": ["logs", "troubleshooting"],
  "copy-key": ["clipboard", "name"],
  "copy-uri": ["clipboard", "address"],
  "theme-dark": ["appearance", "mode"],
  "theme-light": ["appearance", "mode"],
  "theme-system": ["appearance", "automatic", "mode", "operating system"],
  "delete-selection": ["remove"],
  "focus-path": ["address", "location", "uri"],
  "open-diagnostics": ["logs", "troubleshooting"],
  "presign-object": ["generate", "signed", "url", "share", "link"],
  "preview-object": ["open", "view"],
  refresh: ["reload"],
  "rename-selection": ["move", "f2"],
  "toggle-inspector": ["details", "sidebar"],
  "toggle-transfers": ["activity", "jobs", "queue"],
  upload: ["add", "send"],
};
const PRIMARY_SHORTCUT_KEYS: Readonly<Record<string, string>> = {
  "close-tab": "W",
  "copy-key": "C",
  "copy-uri": "Shift C",
  download: "D",
  "focus-path": "L",
  "new-connection": "N",
  "new-tab": "T",
  refresh: "R",
  "select-all": "A",
  "toggle-inspector": "I",
  upload: "U",
};
const DIRECT_SHORTCUTS: Readonly<Record<string, string>> = {
  "delete-selection": "Delete",
  "preview-object": "Space",
  "rename-selection": "F2",
};

export function paletteActionGroup(value: string): PaletteActionGroup {
  if (value.startsWith("connection:") || CONNECTION_ACTIONS.has(value)) {
    return "Connections";
  }
  if (value.startsWith("bucket:") || value.startsWith("jump:")) {
    return "Locations";
  }
  if (VIEW_ACTIONS.has(value)) {
    return "View";
  }
  if (SELECTION_ACTIONS.has(value)) {
    return "Selection";
  }
  if (OBJECT_ACTIONS.has(value)) {
    return "Objects";
  }
  return "Workspace";
}

export function paletteActionDescription(action: PaletteAction): string {
  if (action.value.startsWith("connection:")) {
    return "Make this saved connection active.";
  }
  if (action.value.startsWith("bucket:")) {
    return "Open this bucket in the active tab.";
  }
  if (action.value.startsWith("jump:")) {
    return "Navigate to this path in the active bucket.";
  }
  return ACTION_DESCRIPTIONS[action.value] ?? "Run this command.";
}

export function paletteActionThemeMode(value: string): ThemeMode | undefined {
  if (value === "theme-system") {
    return "system";
  }
  if (value === "theme-light") {
    return "light";
  }
  if (value === "theme-dark") {
    return "dark";
  }
  return undefined;
}

export function paletteActionShortcut(value: string, platform: string): string | undefined {
  const primaryKey = PRIMARY_SHORTCUT_KEYS[value];
  if (primaryKey) {
    const primaryModifier = /Mac|iPhone|iPad/u.test(platform) ? "⌘" : "Ctrl";
    return `${primaryModifier} ${primaryKey}`;
  }
  return DIRECT_SHORTCUTS[value];
}

export function paletteActionMatchesQuery(action: PaletteAction, query: string): boolean {
  const queryWords = query.toLowerCase().split(/\s+/u).filter(Boolean);
  if (queryWords.length === 0) {
    return true;
  }
  const searchableText = [action.label, ...(ACTION_KEYWORDS[action.value] ?? [])]
    .join(" ")
    .toLowerCase();
  return queryWords.every((word) => searchableText.includes(word));
}
