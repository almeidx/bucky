import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState } from "../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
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
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createLayoutActions({
  api,
  layout,
  applyLayoutState,
  setObjectPage,
}: LayoutActionRunnerOptions): LayoutActions {
  async function persistLayout(
    nextLayout: LayoutState | undefined,
    failureStatus: (error: unknown) => string,
  ): Promise<void> {
    if (!nextLayout) {
      return;
    }
    try {
      const state = await api.setLayout(nextLayout);
      applyLayoutState(state);
    } catch (error) {
      setObjectPage((current) => ({
        ...current,
        status: failureStatus(error),
      }));
    }
  }

  async function setInspectorOpen(inspectorOpen: boolean): Promise<void> {
    await persistLayout(inspectorLayoutPatch(layout, inspectorOpen), inspectorLayoutFailureStatus);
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
