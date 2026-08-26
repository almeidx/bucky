import { vi } from "vitest";
import type { RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createDownloadConfirmationActions,
  type DownloadConfirmationApi,
} from "./downloadConfirmationRunner.js";
import {
  downloadDialog,
  objectPage,
  operationReport,
  snapshotWithConfig,
} from "./downloadConfirmationRunnerTestFixtures.js";
import type {
  ChooseDirectory,
  ChooseSavePath,
  SetDownloadPreferences,
  StartDownload,
} from "./downloadConfirmationRunnerTestTypes.js";
import type { DownloadStaleGuards } from "./downloadStaleGuards.js";

export function createHarness(
  options: {
    api?: Partial<DownloadConfirmationApi>;
    dialog?: DialogState;
    page?: ObjectPageState;
    snapshot?: RendererSnapshot;
    staleGuards?: Partial<DownloadStaleGuards>;
  } = {},
) {
  const api = {
    chooseDirectory: vi.fn<ChooseDirectory>(async () => "/tmp/picked-directory"),
    chooseSavePath: vi.fn<ChooseSavePath>(async () => "/tmp/manifest-copy.json"),
    setDownloadPreferences: vi.fn<SetDownloadPreferences>(async () =>
      snapshotWithConfig({ defaultDownloadDirectory: "/tmp/picked-directory" }),
    ),
    startDownload: vi.fn<StartDownload>(async () => operationReport()),
    ...options.api,
  };
  let page = options.page ?? objectPage();
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const staleGuards = {
    closeDownloadDialog: vi.fn<DownloadStaleGuards["closeDownloadDialog"]>(),
    closeStaleDownloadDialog: vi.fn<DownloadStaleGuards["closeStaleDownloadDialog"]>(() => false),
    closeStaleDownloadDialogAfterSnapshot: vi.fn<
      DownloadStaleGuards["closeStaleDownloadDialogAfterSnapshot"]
    >(() => false),
    closeStaleDownloadDialogFor: vi.fn<DownloadStaleGuards["closeStaleDownloadDialogFor"]>(
      () => false,
    ),
    ...options.staleGuards,
  };
  const applyDownloadPreferencesSnapshot = vi.fn<(next: RendererSnapshot) => void>();
  let dialog = options.dialog ?? downloadDialog();
  const setDialog = vi.fn<(update: DialogStateUpdater) => void>((update) => {
    dialog = typeof update === "function" ? update(dialog) : update;
  });
  const actions = createDownloadConfirmationActions({
    api,
    applyDownloadPreferencesSnapshot,
    latestDialog: () => dialog,
    latestSnapshot: () => options.snapshot,
    setDialog,
    staleGuards,
  });

  return {
    actions,
    api,
    applyDownloadPreferencesSnapshot,
    get dialog() {
      return dialog;
    },
    get page() {
      return page;
    },
    setObjectPage,
    staleGuards,
  };
}
