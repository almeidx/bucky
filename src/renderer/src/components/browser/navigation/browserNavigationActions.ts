import type { ObjectRow } from "../../../../../shared/types.js";
import { dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import {
  type BrowserNavigationDirection,
  historyNavigationTarget,
} from "./browserHistoryNavigationTargets.js";
import type {
  BrowserNavigationActions,
  BrowserNavigationActionsOptions,
} from "./browserNavigationActionTypes.js";
import {
  navigateBrowserUp,
  openBrowserPrefixRow,
  openBrowserPrefixRowInNewTab,
  persistBrowserPrefixNavigation,
  refreshBrowserPrefixNavigation,
} from "./browserNavigationPrefixActions.js";

export type { BrowserNavigationActions, BrowserNavigationActionsOptions };

export function createBrowserNavigationActions(
  options: BrowserNavigationActionsOptions,
): BrowserNavigationActions {
  return {
    navigateHistory: (direction) => navigateBrowserHistory(options, direction),
    navigateUp: () => navigateBrowserUp(options),
    openFolderInNewTab: (row) => openBrowserPrefixRowInNewTab(options, row),
    openRow: (row) => openBrowserRow(options, row),
  };
}

export async function navigateBrowserHistory(
  options: BrowserNavigationActionsOptions,
  direction: BrowserNavigationDirection,
): Promise<void> {
  const tab = options.latestActiveTab();
  if (!tab?.connectionId || !tab.bucket) {
    return;
  }
  const source = dialogSourceFromTab(tab);
  if (!source) {
    return;
  }
  const target = historyNavigationTarget(tab, direction);
  if (!target) {
    return;
  }
  const { destination, tab: nextTab } = target;
  if (!(await persistBrowserPrefixNavigation(options, source, nextTab))) {
    return;
  }
  if (destination.bucket !== tab.bucket) {
    await options.loadBucketsWithVisibleBucket(
      destination.connectionId,
      destination.bucket,
      "unverified",
      {
        source: { tabId: source.tabId, connectionId: destination.connectionId },
      },
    );
  }
  await refreshBrowserPrefixNavigation(options, nextTab);
}

export async function openBrowserRow(
  options: BrowserNavigationActionsOptions,
  row: ObjectRow,
): Promise<void> {
  if (!options.latestActiveTab()) {
    return;
  }
  if (row.type === "prefix") {
    await openBrowserPrefixRow(options, row);
    return;
  }
  await options.loadInspector(row.key, true);
}
