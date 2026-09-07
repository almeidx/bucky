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
  "copy-public-url",
  "copy-selection",
  "calculate-folder-size",
  "delete-selection",
  "rename-selection",
  "preview-object",
  "edit-tags",
  "edit-metadata",
  "presign-object",
]);
const ACTION_DESCRIPTIONS: Readonly<Partial<Record<string, string>>> = {
  "add-manual-bucket": "Pin a bucket that is not returned by the provider.",
  download: "Uses your saved download destination when available.",
  "edit-metadata": "Rewrite metadata for the selected object.",
  "import-connections": "Finds AWS CLI and rclone profiles.",
  "copy-public-url": "Copy a browser URL. The object must allow public access.",
  "presign-object": "Anyone with the URL can download until it expires.",
  "test-active-connection": "Tests saved settings; unsaved edits are excluded.",
};
const ACTION_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  "close-diagnostics": ["logs", "troubleshooting"],
  "copy-key": ["clipboard", "name"],
  "copy-public-url": ["clipboard", "browser", "link", "share"],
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
  "rename-selection": ["rename", "move", "f2"],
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

export function paletteActionDescription(action: PaletteAction): string | undefined {
  return action.disabledReason ?? action.metadata ?? ACTION_DESCRIPTIONS[action.value];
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
  const searchableText = [
    action.label,
    action.metadata,
    action.disabledReason,
    ...(action.keywords ?? []),
    ...(ACTION_KEYWORDS[action.value] ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return queryWords.every((word) => searchableText.includes(word));
}
