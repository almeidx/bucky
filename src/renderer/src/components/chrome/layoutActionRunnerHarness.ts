import { vi } from "vitest";
import type { AppState } from "../../../../shared/types.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createLayoutActions,
  type LayoutActionRunnerOptions,
  type LayoutApi,
} from "./layoutActionRunner.js";
import type { LayoutState } from "./layoutState.js";

export type SetLayout = LayoutApi["setLayout"];

export function createHarness(
  options: {
    api?: Partial<LayoutApi>;
    captureInspectorFocusHandoff?: LayoutActionRunnerOptions["captureInspectorFocusHandoff"];
    layout?: LayoutState;
  } = {},
) {
  const currentLayout = "layout" in options ? options.layout : layout({ inspectorOpen: true });
  let page = objectPage();
  const appliedStates: AppState[] = [];
  const api = {
    setLayout: vi.fn<SetLayout>(async (nextLayout) => appState(nextLayout)),
    ...options.api,
  };
  const applyLayoutState = vi.fn<(state: AppState) => void>((state) => {
    appliedStates.push(state);
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const actions = createLayoutActions({
    api,
    latestLayout: () => currentLayout,
    applyLayoutState,
    captureInspectorFocusHandoff: options.captureInspectorFocusHandoff,
    setObjectPage,
  } satisfies LayoutActionRunnerOptions);

  return {
    actions,
    api,
    appliedStates,
    get page() {
      return page;
    },
  };
}

export function layout(overrides: Partial<LayoutState> = {}): LayoutState {
  return {
    diagnosticsOpen: false,
    inspectorOpen: true,
    transferDrawerOpen: false,
    ...overrides,
  };
}

export function appState(nextLayout: LayoutState): AppState {
  return {
    schemaVersion: 1,
    activeTabId: undefined,
    tabs: [],
    layout: nextLayout,
    recentReports: [],
  };
}

function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: false,
  };
}
