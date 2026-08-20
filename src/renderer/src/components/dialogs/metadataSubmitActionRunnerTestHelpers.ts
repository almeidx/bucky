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
  createMetadataActions,
  type MetadataActionRunnerOptions,
  type MetadataSubmitApi,
} from "./metadataSubmitActionRunner.js";
import { activeTab, metadataDialog } from "./objectDetailSubmitStateTestHelpers.js";

export type StartMetadataRewrite = MetadataSubmitApi["startMetadataRewrite"];

export function createMetadataHarness(
  options: {
    api?: Partial<MetadataSubmitApi>;
    dialog?: DialogState;
    latestActiveTab?: () => BrowseTabState | undefined;
  } = {},
) {
  const initialDialog = options.dialog ?? metadataDialog({ contentType: "application/json" });
  let dialog = initialDialog;
  let page = objectPage();
  const api = {
    startMetadataRewrite: vi.fn<StartMetadataRewrite>(async () =>
      operationReport("metadata-rewrite"),
    ),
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
  const actions = createMetadataActions({
    api,
    latestDialog: () => dialog,
    latestActiveTab,
    setDialog,
    setObjectPage,
  } satisfies MetadataActionRunnerOptions);

  return {
    actions,
    api,
    initialDialog,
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
