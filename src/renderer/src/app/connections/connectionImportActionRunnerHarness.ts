import { vi } from "vitest";
import type { RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createConnectionImportActions,
  type ConnectionImportActionRunnerOptions,
  type ConnectionImportApi,
} from "./connectionImportActionRunner.js";
import {
  awsCandidate,
  connection,
  objectPage,
  rendererSnapshot,
} from "./connectionImportActionRunnerTestFixtures.js";
import type {
  ImportCandidates,
  ImportConnection,
} from "./connectionImportActionRunnerTestTypes.js";

export function createHarness(
  options: {
    api?: Partial<ConnectionImportApi>;
    dialog?: DialogState;
    keyringAvailable?: boolean;
    notifyImportSuccess?: ConnectionImportActionRunnerOptions["notifyImportSuccess"];
  } = {},
) {
  let dialog = options.dialog ?? ({ kind: "none" } satisfies DialogState);
  let page = objectPage();
  const appliedSnapshots: RendererSnapshot[] = [];
  const api = {
    importCandidates: vi.fn<ImportCandidates>(async () => [awsCandidate]),
    importConnection: vi.fn<ImportConnection>(async () => rendererSnapshot([connection()])),
    ...options.api,
  };
  const applyConfigSnapshot = vi.fn<(next: RendererSnapshot) => void>((next) => {
    appliedSnapshots.push(next);
  });
  const latestSnapshot = vi.fn<() => RendererSnapshot | undefined>(() => {
    const snapshot = rendererSnapshot([connection()]);
    snapshot.capabilities.keyringAvailable = options.keyringAvailable ?? true;
    return snapshot;
  });
  const setDialog = vi.fn<(update: DialogStateUpdater) => void>((update) => {
    dialog = typeof update === "function" ? update(dialog) : update;
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const actions = createConnectionImportActions({
    api,
    applyConfigSnapshot,
    latestSnapshot,
    notifyImportSuccess: options.notifyImportSuccess,
    setDialog,
    setObjectPage,
  } satisfies ConnectionImportActionRunnerOptions);

  return {
    actions,
    api,
    appliedSnapshots,
    applyConfigSnapshot,
    latestSnapshot,
    get dialog() {
      return dialog;
    },
    get page() {
      return page;
    },
    setDialog,
    setObjectPage,
  };
}
