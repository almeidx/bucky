import { vi } from "vitest";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import { createContextMenuActions } from "./contextMenuActionRunner.js";
import { activeTab } from "./contextMenuTestFixtures.js";

export function createContextMenuHarness(
  options: {
    closeBucketContextMenu?: () => void;
    closeContextMenu?: () => void;
    latestActiveTab?: () => BrowseTabState | undefined;
    objectPagePatch?: Partial<ObjectPageState>;
  } = {},
) {
  let page = objectPage(options.objectPagePatch);
  const closeBucketContextMenu = vi.fn<() => void>(options.closeBucketContextMenu);
  const closeContextMenu = vi.fn<() => void>(options.closeContextMenu);
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(
    options.latestActiveTab ?? activeTab,
  );
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const actions = createContextMenuActions({
    closeBucketContextMenu,
    closeContextMenu,
    latestActiveTab,
    setObjectPage,
  });

  return {
    actions,
    closeBucketContextMenu,
    closeContextMenu,
    get page() {
      return page;
    },
    latestActiveTab,
    setObjectPage,
  };
}

function objectPage(patch: Partial<ObjectPageState> = {}): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
    ...patch,
  };
}
