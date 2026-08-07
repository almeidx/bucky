import type { BrowseTabState } from "./typesBrowser.js";
import type { CapabilityStatus, RendererConfig } from "./typesConnections.js";
import type { TabId } from "./typesCore.js";
import type { DiagnosticEntry } from "./typesDiagnostics.js";
import type { OperationReport, TransferItem } from "./typesOperations.js";

export interface AppState {
  schemaVersion: number;
  activeTabId?: TabId;
  tabs: BrowseTabState[];
  layout: {
    inspectorOpen: boolean;
    transferDrawerOpen: boolean;
    diagnosticsOpen: boolean;
  };
  recentReports: OperationReport[];
}

export interface RendererSnapshot {
  config: RendererConfig;
  state: AppState;
  capabilities: CapabilityStatus;
  diagnostics: DiagnosticEntry[];
  transfers: TransferItem[];
}

export type NativeMenuCommand =
  | "new-connection"
  | "edit-connection"
  | "import-connections"
  | "new-tab"
  | "close-tab"
  | "download"
  | "upload"
  | "copy-key"
  | "copy-uri"
  | "rename-selection"
  | "delete-selection"
  | "select-all"
  | "toggle-inspector"
  | "toggle-transfers"
  | "toggle-diagnostics"
  | "back"
  | "forward"
  | "up"
  | "focus-path"
  | "refresh"
  | "command-palette";

export interface NativeMenuState {
  ready: boolean;
  activeConnection: boolean;
  activeTab: boolean;
  bucketOpen: boolean;
  importAvailable: boolean;
  loadedRowCount: number;
  selectedRowCount: number;
  objectContextFocused: boolean;
  transientSurfaceOpen: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  canGoUp: boolean;
  inspectorOpen: boolean;
  transferDrawerOpen: boolean;
  diagnosticsOpen: boolean;
}

export interface IpcEvents {
  "diagnostics:changed": DiagnosticEntry[];
  "transfers:changed": TransferItem[];
  "reports:changed": OperationReport[];
  "config:changed": RendererConfig;
  "state:changed": AppState;
  "menu:command": NativeMenuCommand;
}
