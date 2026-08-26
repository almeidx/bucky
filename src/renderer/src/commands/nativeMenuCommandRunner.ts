import type {
  BrowseTabState,
  ConnectionMetadata,
  NativeMenuCommand,
  ObjectRow,
} from "../../../shared/types.js";

export interface NativeMenuCommandRunnerContext {
  activeConnection?: ConnectionMetadata;
  activeTab?: BrowseTabState;
  diagnosticsOpen?: boolean;
  importAvailable: boolean;
  selectedRows: ObjectRow[];
  transientSurfaceOpen: boolean;
  closeActiveTab(): Promise<void>;
  copySelection(kind: "key" | "uri", rows?: ObjectRow[]): Promise<void>;
  focusPathInput(): void;
  loadImportCandidates(): Promise<void>;
  navigateHistory(direction: "back" | "forward"): Promise<void>;
  navigateUp(): Promise<void>;
  openCommandPalette(): void;
  openConnectionEditor(connection: ConnectionMetadata): void;
  openNewConnectionDialog(): void;
  openNewTab(): Promise<void>;
  openSingleObjectRename(): void;
  refreshPrefix(tab: BrowseTabState): Promise<void>;
  requestDelete(): Promise<void>;
  requestDownload(): Promise<void>;
  requestUpload(): Promise<void>;
  selectAllLoaded(): Promise<void>;
  setDiagnosticsOpen(open: boolean): Promise<unknown>;
  toggleInspector(): Promise<void>;
  toggleTransferDrawer(): Promise<void>;
}

export async function runNativeMenuCommand(
  context: NativeMenuCommandRunnerContext,
  command: NativeMenuCommand,
): Promise<void> {
  if (context.transientSurfaceOpen) {
    return;
  }

  if (command === "command-palette") {
    context.openCommandPalette();
  } else if (command === "new-connection") {
    context.openNewConnectionDialog();
  } else if (command === "edit-connection" && context.activeConnection) {
    context.openConnectionEditor(context.activeConnection);
  } else if (command === "import-connections" && context.importAvailable) {
    await context.loadImportCandidates();
  } else if (command === "new-tab") {
    await context.openNewTab();
  } else if (command === "close-tab") {
    await context.closeActiveTab();
  } else if (command === "download") {
    await context.requestDownload();
  } else if (command === "upload") {
    await context.requestUpload();
  } else if (command === "copy-key") {
    await context.copySelection("key", context.selectedRows);
  } else if (command === "copy-uri") {
    if (context.activeTab?.bucket) {
      await context.copySelection("uri", context.selectedRows);
    }
  } else if (command === "rename-selection") {
    context.openSingleObjectRename();
  } else if (command === "delete-selection") {
    await context.requestDelete();
  } else if (command === "select-all") {
    await context.selectAllLoaded();
  } else if (command === "toggle-inspector") {
    await context.toggleInspector();
  } else if (command === "toggle-transfers") {
    await context.toggleTransferDrawer();
  } else if (command === "toggle-diagnostics" && context.diagnosticsOpen !== undefined) {
    await context.setDiagnosticsOpen(!context.diagnosticsOpen);
  } else if (command === "back") {
    await context.navigateHistory("back");
  } else if (command === "forward") {
    await context.navigateHistory("forward");
  } else if (command === "up") {
    await context.navigateUp();
  } else if (command === "focus-path") {
    context.focusPathInput();
  } else if (command === "refresh" && context.activeTab) {
    await context.refreshPrefix(context.activeTab);
  }
}
