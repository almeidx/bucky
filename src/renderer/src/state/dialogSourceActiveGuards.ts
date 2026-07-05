import type { BrowseTabState } from "../../../shared/types.js";
import type {
  BucketSelectionSource,
  ConnectionDialogSource,
  ConnectionSelectionSource,
  CopyContextSource,
  DialogSource,
} from "./dialogSources.js";

export function isActiveDialogSource(
  tab: BrowseTabState | undefined,
  source: DialogSource,
): boolean {
  return (
    tab?.id === source.tabId &&
    tab.connectionId === source.connectionId &&
    tab.bucket === source.bucket &&
    tab.prefix === source.prefix
  );
}

export function isActiveConnectionDialogSource(
  tab: BrowseTabState | undefined,
  source: ConnectionDialogSource,
): boolean {
  return tab?.id === source.tabId && tab.connectionId === source.connectionId;
}

export function isActiveCopyContextSource(
  tab: BrowseTabState | undefined,
  source: CopyContextSource,
): boolean {
  return "bucket" in source
    ? isActiveDialogSource(tab, source)
    : isActiveConnectionDialogSource(tab, source);
}

export function isActiveConnectionSelectionSource(
  tab: BrowseTabState | undefined,
  source: ConnectionSelectionSource,
): boolean {
  return (
    tab?.id === source.tabId &&
    tab.connectionId === source.connectionId &&
    tab.bucket === source.bucket &&
    tab.prefix === source.prefix
  );
}

export function isActiveBucketSelectionSource(
  tab: BrowseTabState | undefined,
  source: BucketSelectionSource,
): boolean {
  return (
    tab?.id === source.tabId &&
    tab.connectionId === source.connectionId &&
    tab.bucket === source.bucket &&
    tab.prefix === source.prefix
  );
}
