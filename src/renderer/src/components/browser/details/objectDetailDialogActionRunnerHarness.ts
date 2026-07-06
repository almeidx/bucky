import { vi } from "vitest";
import type { BrowseTabState, PreviewResult } from "../../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../../state/dialogStore.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../../state/objectPageStore.js";
import {
  createObjectDetailDialogActions,
  type ObjectDetailDialogActionRunnerOptions,
} from "./objectDetailDialogActionRunner.js";
import {
  activeTab,
  objectDetails,
  objectPage,
  previewResult,
} from "./objectDetailDialogActionRunnerTestFixtures.js";
import type { LoadObjectDetails } from "./objectDetailDialogActionRunnerTestTypes.js";

export function createHarness(
  options: {
    activeTab?: BrowseTabState;
    latestActiveTab?: () => BrowseTabState | undefined;
    loadObjectDetailsForLocation?: LoadObjectDetails;
  } = {},
) {
  const active = "activeTab" in options ? options.activeTab : activeTab();
  let dialog: DialogState = { kind: "none" };
  let page = objectPage();
  let preview: PreviewResult | undefined = previewResult();
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(
    options.latestActiveTab ?? (() => active),
  );
  const loadObjectDetailsForLocation = vi.fn<LoadObjectDetails>(
    options.loadObjectDetailsForLocation ?? (async () => objectDetails()),
  );
  const setDialog = vi.fn<(update: DialogStateUpdater) => void>((update) => {
    dialog = typeof update === "function" ? update(dialog) : update;
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const setPreview = vi.fn<(update: ObjectDetailsUpdater<PreviewResult>) => void>((update) => {
    preview = typeof update === "function" ? update(preview) : update;
  });
  const actions = createObjectDetailDialogActions({
    activeTab: active,
    latestActiveTab,
    loadObjectDetailsForLocation,
    setDialog,
    setObjectPage,
    setPreview,
  } satisfies ObjectDetailDialogActionRunnerOptions);

  return {
    actions,
    get dialog() {
      return dialog;
    },
    latestActiveTab,
    loadObjectDetailsForLocation,
    get page() {
      return page;
    },
    get preview() {
      return preview;
    },
    setDialog,
    setObjectPage,
    setPreview,
  };
}
