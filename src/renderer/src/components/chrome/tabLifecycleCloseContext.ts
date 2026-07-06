import type { BrowseTabState } from "../../../../shared/types.js";
import { connectionSelectionSourceFromTab } from "../../utils/appHelpers.js";
import type { ConnectionSelectionSource } from "../../state/dialogSources.js";

export interface TabLifecycleCloseContext {
  activeBeforeClose?: BrowseTabState;
  closingActiveTab: boolean;
  source?: ConnectionSelectionSource;
}

export function tabLifecycleCloseContext(
  tabToClose: BrowseTabState,
  activeBeforeClose?: BrowseTabState,
): TabLifecycleCloseContext {
  const closingActiveTab = activeBeforeClose?.id === tabToClose.id;
  return {
    activeBeforeClose,
    closingActiveTab,
    source: closingActiveTab ? connectionSelectionSourceFromTab(tabToClose) : undefined,
  };
}
