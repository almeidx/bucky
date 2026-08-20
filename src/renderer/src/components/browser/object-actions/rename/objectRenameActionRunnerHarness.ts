import { vi } from "vitest";
import type { BrowseTabState } from "../../../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import {
  createObjectRenameActionRunner,
  type ObjectRenameActionRunnerOptions,
  type ObjectRenameApi,
} from "./objectRenameActionRunner.js";
import { activeTab, objectPage, operationReport } from "./objectRenameActionRunnerTestFixtures.js";
import type { ApplyOptimisticRename, StartRename } from "./objectRenameActionRunnerTestTypes.js";

export function createHarness(
  options: {
    api?: Partial<ObjectRenameApi>;
    dialog?: DialogState;
    latestActiveTab?: () => BrowseTabState | undefined;
  } = {},
) {
  let dialog = options.dialog ?? ({ kind: "none" } satisfies DialogState);
  let page = objectPage();
  const api = {
    startRename: vi.fn<StartRename>(async () => operationReport()),
    ...options.api,
  };
  const applyOptimisticSingleObjectRename = vi.fn<ApplyOptimisticRename>(async () => undefined);
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(
    options.latestActiveTab ?? (() => activeTab()),
  );
  const setDialog = vi.fn<(update: DialogStateUpdater) => void>((update) => {
    dialog = typeof update === "function" ? update(dialog) : update;
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const actions = createObjectRenameActionRunner({
    api,
    applyOptimisticSingleObjectRename,
    latestDialog: () => dialog,
    latestActiveTab,
    setDialog,
    setObjectPage,
  } satisfies ObjectRenameActionRunnerOptions);

  return {
    actions,
    api,
    applyOptimisticSingleObjectRename,
    get dialog() {
      return dialog;
    },
    latestActiveTab,
    get page() {
      return page;
    },
    setDialog,
    setObjectPage,
  };
}
