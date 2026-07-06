import type { ObjectRow } from "../../../../../shared/types.js";
import type { BrowserNavigationActionsOptions } from "./browserNavigationActionTypes.js";
import { openBrowserPrefixRow } from "./browserNavigationPrefixActions.js";

export async function openBrowserRow(
  options: BrowserNavigationActionsOptions,
  row: ObjectRow,
): Promise<void> {
  if (!options.activeTab) {
    return;
  }
  if (row.type === "prefix") {
    await openBrowserPrefixRow(options, row);
    return;
  }
  await options.loadInspector(row.key, true);
}
