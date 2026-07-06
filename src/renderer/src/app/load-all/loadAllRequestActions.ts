import { estimateLoadAll } from "../../../../shared/model.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import { dialogSourceFromTab } from "../../utils/appHelpers.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type { LoadAllReason, LoadAllSort } from "./loadAllTypes.js";

interface LoadAllRequestActionOptions {
  activeTab?: BrowseTabState;
  page: ObjectPageState;
  setDialog(update: DialogStateUpdater): void;
}

export function createRequestLoadAllAction({
  activeTab,
  page,
  setDialog,
}: LoadAllRequestActionOptions) {
  return function requestLoadAll(reason: LoadAllReason = "manual", sort?: LoadAllSort): void {
    const source = dialogSourceFromTab(activeTab);
    if (!source || !page.isTruncated) {
      return;
    }
    setDialog({
      kind: "load-all",
      source,
      reason,
      estimate: estimateLoadAll(page.rows.length, page.isTruncated),
      filterText: activeTab?.filterText ?? "",
      loadedCount: page.rows.length,
      sort,
    });
  };
}
