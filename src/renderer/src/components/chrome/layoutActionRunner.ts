import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState } from "../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { InspectorFocusRestore } from "./inspectorFocusHandoff.js";
import {
  diagnosticsLayoutFailureStatus,
  diagnosticsLayoutPatch,
  inspectorLayoutFailureStatus,
  inspectorLayoutPatch,
  toggledTransferDrawerLayout,
  transferDrawerLayoutFailureStatus,
  type LayoutState,
} from "./layoutState.js";

export type LayoutApi = Pick<BuckyApi, "setLayout">;

export interface LayoutActions {
  setDiagnosticsOpen(diagnosticsOpen: boolean): Promise<void>;
  setInspectorOpen(inspectorOpen: boolean): Promise<void>;
  toggleInspector(): Promise<void>;
  toggleTransferDrawer(): Promise<void>;
}

export interface LayoutActionRunnerOptions {
  api: LayoutApi;
  layout?: LayoutState;
  applyLayoutState(state: AppState): void;
  captureInspectorFocusHandoff?(): InspectorFocusRestore | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createLayoutActions({
  api,
  layout,
  applyLayoutState,
  captureInspectorFocusHandoff,
  setObjectPage,
}: LayoutActionRunnerOptions): LayoutActions {
  async function persistLayout(
    nextLayout: LayoutState | undefined,
    failureStatus: (error: unknown) => string,
  ): Promise<boolean> {
    if (!nextLayout) {
      return false;
    }
    try {
      const state = await api.setLayout(nextLayout);
      applyLayoutState(state);
      return true;
    } catch (error) {
      setObjectPage((current) => ({
        ...current,
        status: failureStatus(error),
      }));
      return false;
    }
  }

  async function setInspectorOpen(inspectorOpen: boolean): Promise<void> {
    const restoreFocus = inspectorOpen ? undefined : captureInspectorFocusHandoff?.();
    const persisted = await persistLayout(
      inspectorLayoutPatch(layout, inspectorOpen),
      inspectorLayoutFailureStatus,
    );
    if (persisted) {
      restoreFocus?.();
    }
  }

  async function setDiagnosticsOpen(diagnosticsOpen: boolean): Promise<void> {
    await persistLayout(diagnosticsLayoutPatch(layout, diagnosticsOpen), (error) =>
      diagnosticsLayoutFailureStatus(diagnosticsOpen, error),
    );
  }

  async function toggleInspector(): Promise<void> {
    if (!layout) {
      return;
    }
    await setInspectorOpen(!layout.inspectorOpen);
  }

  async function toggleTransferDrawer(): Promise<void> {
    await persistLayout(toggledTransferDrawerLayout(layout), transferDrawerLayoutFailureStatus);
  }

  return {
    setDiagnosticsOpen,
    setInspectorOpen,
    toggleInspector,
    toggleTransferDrawer,
  };
}
