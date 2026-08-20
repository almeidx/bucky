import { vi } from "vitest";
import type {
  BrowseTabState,
  OperationId,
  OperationKind,
  OperationReport,
} from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createTagActions,
  type TagActionRunnerOptions,
  type TagSubmitApi,
} from "./tagSubmitActionRunner.js";
import { activeTab, tagDialog } from "./objectDetailSubmitStateTestHelpers.js";

export type StartTagEdit = TagSubmitApi["startTagEdit"];

export function createTagHarness(
  options: {
    api?: Partial<TagSubmitApi>;
    dialog?: DialogState;
    latestActiveTab?: () => BrowseTabState | undefined;
  } = {},
) {
  const initialDialog = options.dialog ?? tagDialog();
  let dialog = initialDialog;
  let page = objectPage();
  const api = {
    startTagEdit: vi.fn<StartTagEdit>(async () => operationReport("tag-edit")),
    ...options.api,
  };
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(
    options.latestActiveTab ?? (() => activeTab()),
  );
  const setDialog = vi.fn<(update: DialogStateUpdater) => void>((update) => {
    dialog = typeof update === "function" ? update(dialog) : update;
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const actions = createTagActions({
    api,
    latestDialog: () => dialog,
    latestActiveTab,
    setDialog,
    setObjectPage,
  } satisfies TagActionRunnerOptions);

  return {
    actions,
    api,
    initialDialog,
    latestActiveTab,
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

function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
}

function operationReport(kind: OperationKind): OperationReport {
  return {
    id: "operation-1" as OperationId,
    kind,
    status: "queued",
    createdAt: "2026-06-22T00:00:00.000Z",
    updatedAt: "2026-06-22T00:00:00.000Z",
    summary: "Queued operation.",
    itemCount: 1,
    succeeded: 0,
    failed: 0,
    canceled: 0,
    details: [],
  };
}
