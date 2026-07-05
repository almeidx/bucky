import type { BrowseTabState } from "../../../shared/types.js";
import type {
  BucketSelectionSource,
  ConnectionDialogSource,
  ConnectionSelectionSource,
  DialogSource,
} from "./dialogSources.js";

export function dialogSourceFromTab(tab?: BrowseTabState): DialogSource | undefined {
  if (!tab?.connectionId || !tab.bucket) {
    return undefined;
  }
  return {
    tabId: tab.id,
    connectionId: tab.connectionId,
    bucket: tab.bucket,
    prefix: tab.prefix,
  };
}

export function connectionDialogSourceFromTab(
  tab?: BrowseTabState,
): ConnectionDialogSource | undefined {
  if (!tab?.connectionId) {
    return undefined;
  }
  return {
    tabId: tab.id,
    connectionId: tab.connectionId,
  };
}

export function connectionSelectionSourceFromTab(
  tab?: BrowseTabState,
): ConnectionSelectionSource | undefined {
  if (!tab) {
    return undefined;
  }
  return {
    tabId: tab.id,
    connectionId: tab.connectionId,
    bucket: tab.bucket,
    prefix: tab.prefix,
  };
}

export function bucketSelectionSourceFromTab(
  tab?: BrowseTabState,
): BucketSelectionSource | undefined {
  if (!tab?.connectionId) {
    return undefined;
  }
  return {
    tabId: tab.id,
    connectionId: tab.connectionId,
    bucket: tab.bucket,
    prefix: tab.prefix,
  };
}
