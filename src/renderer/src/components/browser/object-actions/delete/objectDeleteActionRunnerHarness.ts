import { vi } from "vitest";
import type {
  BrowseTabState,
  HeadObjectDetails,
  ObjectRow,
} from "../../../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import {
  createObjectDeleteActions,
  type ObjectDeleteActionsOptions,
  type ObjectDeleteApi,
} from "./objectDeleteActionRunner.js";
import type { ApplyOptimisticDelete } from "./objectDeleteActionRunnerTestTypes.js";
import {
  activeTab,
  objectPage,
  objectRow,
  operationReport,
  prefixRow,
} from "./objectDeleteActionRunnerTestFixtures.js";
import type { BucketVersioning, StartDelete } from "./objectDeleteActionRunnerTestTypes.js";

export function createHarness(
  options: {
    activeTab?: BrowseTabState;
    api?: Partial<ObjectDeleteApi>;
    dialog?: DialogState;
    inspector?: HeadObjectDetails;
    latestActiveTab?: () => BrowseTabState | undefined;
    selectedRows?: ObjectRow[];
  } = {},
) {
  const active = "activeTab" in options ? options.activeTab : activeTab();
  let dialog = options.dialog ?? ({ kind: "none" } satisfies DialogState);
  let page = objectPage();
  const api = {
    bucketVersioning: vi.fn<BucketVersioning>(async () => undefined),
    startDelete: vi.fn<StartDelete>(async () => operationReport()),
    ...options.api,
  };
  const applyOptimisticDelete = vi.fn<ApplyOptimisticDelete>(async () => undefined);
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(
    options.latestActiveTab ?? (() => active),
  );
  const setDialog = vi.fn<(update: DialogStateUpdater) => void>((update) => {
    dialog = typeof update === "function" ? update(dialog) : update;
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const actions = createObjectDeleteActions({
    api,
    applyOptimisticDelete,
    latestActiveTab,
    latestDialog: () => dialog,
    latestInspector: () => options.inspector,
    latestSelection: () => ({
      activeTab: active,
      selectedRows: options.selectedRows ?? [objectRow, prefixRow],
    }),
    setDialog,
    setObjectPage,
  } satisfies ObjectDeleteActionsOptions);

  return {
    actions,
    api,
    applyOptimisticDelete,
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
