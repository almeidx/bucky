import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type { BrowserNavigationActionsOptions } from "./browserNavigationActionTypes.js";
import { STALE_PREFIX_NAVIGATION_STATUS } from "./browserNavigationState.js";
import {
  parentPrefixNavigationTab,
  prefixRowNewTab,
  prefixRowNavigationTab,
} from "./browserPrefixNavigationTargets.js";

export async function navigateBrowserUp(options: BrowserNavigationActionsOptions): Promise<void> {
  const tab = options.latestActiveTab();
  if (!tab?.connectionId || !tab.bucket || !tab.prefix) {
    return;
  }
  const source = dialogSourceFromTab(tab);
  if (!source) {
    return;
  }
  const nextTab = parentPrefixNavigationTab(tab);
  if (!(await persistBrowserPrefixNavigation(options, source, nextTab))) {
    return;
  }
  await refreshBrowserPrefixNavigation(options, nextTab);
}

export async function openBrowserPrefixRow(
  options: BrowserNavigationActionsOptions,
  row: ObjectRow,
): Promise<void> {
  const tab = options.latestActiveTab();
  if (!tab) {
    return;
  }
  const source = dialogSourceFromTab(tab);
  if (!source) {
    return;
  }
  const nextTab = prefixRowNavigationTab(tab, row);
  if (!nextTab) {
    return;
  }
  if (!(await persistBrowserPrefixNavigation(options, source, nextTab))) {
    return;
  }
  await refreshBrowserPrefixNavigation(options, nextTab);
}

export async function openBrowserPrefixRowInNewTab(
  options: BrowserNavigationActionsOptions,
  row: ObjectRow,
): Promise<void> {
  const tab = options.latestActiveTab();
  if (!tab) {
    return;
  }
  const source = dialogSourceFromTab(tab);
  if (!source) {
    return;
  }
  const nextTab = prefixRowNewTab(tab, row);
  if (!nextTab) {
    return;
  }
  if (
    !(await persistBrowserPrefixNavigation(
      options,
      source,
      nextTab,
      "Open folder in new tab failed",
    ))
  ) {
    return;
  }
  await refreshBrowserPrefixNavigation(options, nextTab);
}

export async function persistBrowserPrefixNavigation(
  { cleanupActions, navigationStateActions }: BrowserNavigationActionsOptions,
  source: DialogSource,
  nextTab: BrowseTabState,
  failureLabel = "Navigation update failed",
): Promise<boolean> {
  const updated = await navigationStateActions.updateNavigationState(source, nextTab, failureLabel);
  if (!updated) {
    return false;
  }
  cleanupActions.clearBrowserSelection();
  return true;
}

export async function refreshBrowserPrefixNavigation(
  { refreshPrefix }: BrowserNavigationActionsOptions,
  nextTab: BrowseTabState,
): Promise<void> {
  await refreshPrefix(nextTab, {
    source: dialogSourceFromTab(nextTab),
    staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
  });
}
