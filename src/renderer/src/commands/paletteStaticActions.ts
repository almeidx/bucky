import type { BrowseTabState, RendererSnapshot } from "../../../shared/types.js";
import type { PaletteAction } from "./paletteActionTypes.js";

export function buildStaticPaletteActions({
  importAvailable,
  snapshot,
  tab,
}: {
  importAvailable: boolean;
  snapshot: RendererSnapshot;
  tab?: BrowseTabState;
}): PaletteAction[] {
  return [
    { value: "refresh", label: "Refresh" },
    { value: "new-tab", label: "New Tab" },
    ...(tab ? [{ value: "close-tab", label: "Close Tab" }] : []),
    ...(tab?.connectionId ? [{ value: "focus-path", label: "Focus Path Bar" }] : []),
    { value: "new-connection", label: "New Connection" },
    ...connectionScopedStaticActions(tab),
    ...(importAvailable ? [{ value: "import-connections", label: "Import Connections" }] : []),
    {
      value: "toggle-inspector",
      label: snapshot.state.layout.inspectorOpen ? "Hide Inspector" : "Show Inspector",
    },
    {
      value: "toggle-transfers",
      label: snapshot.state.layout.transferDrawerOpen ? "Hide Activity" : "Show Activity",
    },
    { value: "theme-system", label: "Use System Theme" },
    { value: "theme-light", label: "Use Light Theme" },
    { value: "theme-dark", label: "Use Dark Theme" },
    snapshot.state.layout.diagnosticsOpen
      ? { value: "close-diagnostics", label: "Close Diagnostics" }
      : { value: "open-diagnostics", label: "Open Diagnostics" },
    { value: "select-all", label: "Select All Loaded" },
    ...(tab?.connectionId && tab.bucket
      ? [{ value: "upload", label: "Upload Files or Folders" }]
      : []),
  ];
}

function connectionScopedStaticActions(tab: BrowseTabState | undefined): PaletteAction[] {
  return tab?.connectionId
    ? [
        { value: "edit-active-connection", label: "Edit Active Connection" },
        { value: "test-active-connection", label: "Test Active Connection" },
        { value: "add-manual-bucket", label: "Add Manual Bucket" },
        { value: "refresh-buckets", label: "Refresh Buckets" },
      ]
    : [];
}
