import { vi } from "vitest";
import type { RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createRowSoftCeilingActions,
  type RowSoftCeilingActionRunnerOptions,
  type RowSoftCeilingApi,
} from "./rowSoftCeilingActionRunner.js";

export type SetRowSoftCeiling = RowSoftCeilingApi["setRowSoftCeiling"];

export function createHarness(
  options: {
    api?: Partial<RowSoftCeilingApi>;
    dialog?: DialogState;
    rowSoftCeiling?: number;
  } = {},
) {
  let dialog = options.dialog ?? ({ kind: "none" } satisfies DialogState);
  let page = objectPage();
  const appliedSnapshots: RendererSnapshot[] = [];
  const api = {
    setRowSoftCeiling: vi.fn<SetRowSoftCeiling>(async (ceiling) => rendererSnapshot(ceiling)),
    ...options.api,
  };
  const applyRowSoftCeilingSnapshot = vi.fn<(next: RendererSnapshot) => void>((next) => {
    appliedSnapshots.push(next);
  });
  const setDialog = vi.fn<(update: DialogStateUpdater) => void>((update) => {
    dialog = typeof update === "function" ? update(dialog) : update;
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const actions = createRowSoftCeilingActions({
    api,
    latestDialog: () => dialog,
    latestRowSoftCeiling: () => options.rowSoftCeiling,
    applyRowSoftCeilingSnapshot,
    setDialog,
    setObjectPage,
  } satisfies RowSoftCeilingActionRunnerOptions);

  return {
    actions,
    api,
    appliedSnapshots,
    get dialog() {
      return dialog;
    },
    get page() {
      return page;
    },
  };
}

export function rowCeilingDialog(
  overrides: Partial<Extract<DialogState, { kind: "row-ceiling" }>> = {},
): Extract<DialogState, { kind: "row-ceiling" }> {
  return {
    kind: "row-ceiling",
    loadedCount: 10_000,
    ceiling: 10_000,
    nextCeiling: 20_000,
    ...overrides,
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

export function rendererSnapshot(rowSoftCeiling: number): RendererSnapshot {
  return {
    config: {
      schemaVersion: 1,
      rowSoftCeiling,
      defaultDownloadDirectory: undefined,
      alwaysAskDownloadDirectory: true,
      verboseLogging: false,
      connections: [],
    },
    state: {
      schemaVersion: 1,
      activeTabId: undefined,
      tabs: [],
      layout: {
        diagnosticsOpen: false,
        inspectorOpen: true,
        transferDrawerOpen: false,
      },
      recentReports: [],
    },
    capabilities: {
      keyringAvailable: true,
      importAwsReadable: true,
      importRcloneReadable: true,
      desktopIntegration: "electron-shell",
      warnings: [],
    },
    diagnostics: [],
    transfers: [],
  };
}
