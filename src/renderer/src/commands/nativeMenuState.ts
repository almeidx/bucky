import type {
  AppState,
  BrowseTabState,
  ConnectionMetadata,
  NativeMenuState,
} from "../../../shared/types.js";
import { isObjectContextKeyboardFocus } from "../shortcuts/appKeyboardShortcutResolutionGuards.js";
import { isEditableTarget } from "../shortcuts/appKeyboardShortcutHelpers.js";
import { hasOpenAppTransientSurfaceElement } from "../shortcuts/appKeyboardShortcutSurfaceGuards.js";

export interface NativeMenuStateContext {
  activeConnection?: ConnectionMetadata;
  activeTab?: BrowseTabState;
  downloadPending: boolean;
  importAvailable: boolean;
  layout?: AppState["layout"];
  loadedRowCount: number;
  ready: boolean;
  selectedRowCount: number;
  transientSurfaceOpen: boolean;
}

export function buildNativeMenuState(
  context: NativeMenuStateContext,
  activeElement: Element | null,
  root: ParentNode | null,
): NativeMenuState {
  const { activeTab, layout } = context;
  return {
    ready: context.ready,
    activeConnection: Boolean(context.activeConnection),
    activeTab: Boolean(activeTab),
    bucketOpen: Boolean(activeTab?.connectionId && activeTab.bucket),
    importAvailable: context.importAvailable,
    loadedRowCount: context.loadedRowCount,
    selectedRowCount: context.selectedRowCount,
    objectContextFocused:
      isObjectContextKeyboardFocus(activeElement) && !isEditableTarget(activeElement),
    transientSurfaceOpen: context.transientSurfaceOpen || hasOpenAppTransientSurfaceElement(root),
    canGoBack: Boolean(activeTab?.historyBack?.length),
    canGoForward: Boolean(activeTab?.historyForward?.length),
    canGoUp: Boolean(activeTab?.bucket && activeTab.prefix),
    inspectorOpen: Boolean(layout?.inspectorOpen),
    transferDrawerOpen: Boolean(layout?.transferDrawerOpen),
    diagnosticsOpen: Boolean(layout?.diagnosticsOpen),
    downloadPending: context.downloadPending,
  };
}
