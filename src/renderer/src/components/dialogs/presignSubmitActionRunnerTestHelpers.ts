import { vi } from "vitest";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createPresignActions,
  type PresignActionRunnerOptions,
  type PresignSubmitApi,
} from "./presignSubmitActionRunner.js";
import { activeTab, presignDialog, presignResult } from "./objectDetailSubmitStateTestHelpers.js";

export type Presign = PresignSubmitApi["presign"];

export function createPresignHarness(
  options: {
    api?: Partial<PresignSubmitApi>;
    dialog?: DialogState;
    latestActiveTab?: () => BrowseTabState | undefined;
  } = {},
) {
  const initialDialog = options.dialog ?? presignDialog();
  let dialog = initialDialog;
  let page = objectPage();
  const api = {
    presign: vi.fn<Presign>(async () => presignResult()),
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
  const actions = createPresignActions({
    api,
    latestDialog: () => dialog,
    latestActiveTab,
    setDialog,
    setObjectPage,
  } satisfies PresignActionRunnerOptions);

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
