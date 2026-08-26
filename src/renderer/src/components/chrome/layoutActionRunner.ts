import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState } from "../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { InspectorFocusRestore } from "./inspectorFocusHandoff.js";
import {
  rememberDiagnosticsReturnFocus,
  restoreDiagnosticsReturnFocus,
} from "../diagnostics/diagnosticsFocusTarget.js";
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
  setDiagnosticsOpen(diagnosticsOpen: boolean): Promise<string | undefined>;
  setInspectorOpen(inspectorOpen: boolean): Promise<void>;
  toggleInspector(): Promise<void>;
  toggleTransferDrawer(): Promise<void>;
}

export interface LayoutActionRunnerOptions {
  api: LayoutApi;
  latestLayout(): LayoutState | undefined;
  applyLayoutState(state: AppState): void;
  captureInspectorFocusHandoff?(): InspectorFocusRestore | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createLayoutActions({
  api,
  latestLayout,
  applyLayoutState,
  captureInspectorFocusHandoff,
  setObjectPage,
}: LayoutActionRunnerOptions): LayoutActions {
  let diagnosticsPending = false;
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
      inspectorLayoutPatch(latestLayout(), inspectorOpen),
      inspectorLayoutFailureStatus,
    );
    if (persisted) {
      restoreFocus?.();
    }
  }

  async function setDiagnosticsOpen(diagnosticsOpen: boolean): Promise<string | undefined> {
    const nextLayout = diagnosticsLayoutPatch(latestLayout(), diagnosticsOpen);
    if (!nextLayout || diagnosticsPending) {
      return undefined;
    }
    diagnosticsPending = true;
    if (diagnosticsOpen) {
      rememberDiagnosticsReturnFocus();
    }
    try {
      const state = await api.setLayout(nextLayout);
      applyLayoutState(state);
      return undefined;
    } catch (error) {
      const status = diagnosticsLayoutFailureStatus(diagnosticsOpen, error);
      setObjectPage((current) => ({ ...current, status }));
      if (diagnosticsOpen) {
        restoreDiagnosticsReturnFocus();
      }
      return status;
    } finally {
      diagnosticsPending = false;
    }
  }

  async function toggleInspector(): Promise<void> {
    const layout = latestLayout();
    if (!layout) {
      return;
    }
    await setInspectorOpen(!layout.inspectorOpen);
  }

  async function toggleTransferDrawer(): Promise<void> {
    await persistLayout(
      toggledTransferDrawerLayout(latestLayout()),
      transferDrawerLayoutFailureStatus,
    );
  }

  return {
    setDiagnosticsOpen,
    setInspectorOpen,
    toggleInspector,
    toggleTransferDrawer,
  };
}
