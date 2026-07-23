import type {
  BrowserNavigationActions,
  BrowserNavigationActionsOptions,
} from "./browserNavigationActionTypes.js";
import { navigateBrowserHistory } from "./browserNavigationHistoryActions.js";
import {
  navigateBrowserUp,
  openBrowserPrefixRowInNewTab,
} from "./browserNavigationPrefixActions.js";
import { openBrowserRow } from "./browserNavigationRowActions.js";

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
