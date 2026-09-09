import { vi } from "vitest";
import type { BrowseTabState } from "../../../../../../shared/types.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import { createOptimisticRenameActionRunner } from "./optimisticRenameActionRunner.js";
import { browseTab, objectPage, row, siblingRow } from "./optimisticRenameStateTestHelpers.js";

export function createHarness(
  options: {
    latestActiveTab?: () => BrowseTabState | undefined;
    page?: ObjectPageState;
  } = {},
) {
  const activeTab = browseTab({ selectedKeys: [row.key], selectedRowIds: [row.id] });
  let page = options.page ?? objectPage([row, siblingRow]);
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const closeContextMenu = vi.fn<() => void>();
  const actions = createOptimisticRenameActionRunner({
    closeContextMenu,
    latestActiveTab: options.latestActiveTab ?? (() => activeTab),
    setObjectPage,
  });

  return {
    actions,
    activeTab,
    closeContextMenu,
    get page() {
      return page;
    },
    setObjectPage,
  };
}
