import type { BrowseTabState, BucketSummary } from "../../../../shared/types.js";
import { isSameDeleteBucketDialog } from "../../state/dialogSourceComparisons.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogStore.js";
import { deletedBucketObjectPage } from "./bucketDeleteStatusState.js";

export { deletedBucketObjectPage };

export function closeMatchingDeleteBucketDialog(
  current: DialogState,
  bucket: BucketSummary,
  source: ConnectionDialogSource,
): DialogState {
  return isSameDeleteBucketDialog(current, bucket, source) ? { kind: "none" } : current;
}

export function removeDeletedBucket(current: BucketSummary[], bucketName: string): BucketSummary[] {
  return current.filter((item) => item.name !== bucketName);
}

export function clearedDeletedBucketTab(
  active: BrowseTabState | undefined,
  source: ConnectionDialogSource,
  bucketName: string,
): BrowseTabState | undefined {
  if (
    !active ||
    active.id !== source.tabId ||
    active.connectionId !== source.connectionId ||
    active.bucket !== bucketName
  ) {
    return undefined;
  }

  return {
    ...active,
    bucket: undefined,
    prefix: "",
    filterText: "",
    sort: undefined,
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
    historyBack: [],
    historyForward: [],
  };
}

export function clearedDeletedBucketTabs(
  tabs: BrowseTabState[],
  source: ConnectionDialogSource,
  bucketName: string,
): BrowseTabState[] {
  return tabs.flatMap((tab) => {
    if (tab.connectionId !== source.connectionId || tab.bucket !== bucketName) {
      return [];
    }
    return [
      {
        ...tab,
        bucket: undefined,
        prefix: "",
        filterText: "",
        sort: undefined,
        selectedKeys: [],
        selectedRowIds: [],
        loaded: false,
        historyBack: [],
        historyForward: [],
      },
    ];
  });
}
