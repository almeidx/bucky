import { dialogSourceFromTab } from "../../../utils/appHelpers.js";
import type { BrowserNavigationActionsOptions } from "./browserNavigationActionTypes.js";
import {
  persistBrowserPrefixNavigation,
  refreshBrowserPrefixNavigation,
} from "./browserNavigationPrefixActions.js";
import {
  type BrowserNavigationDirection,
  historyNavigationTarget,
} from "./browserHistoryNavigationTargets.js";

export async function navigateBrowserHistory(
  options: BrowserNavigationActionsOptions,
  direction: BrowserNavigationDirection,
): Promise<void> {
  const tab = options.activeTab;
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
