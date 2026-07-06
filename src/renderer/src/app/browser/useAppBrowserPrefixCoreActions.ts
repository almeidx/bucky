import {
  type TabLifecycleActions,
  useTabLifecycleActions,
} from "../../components/chrome/useTabLifecycleActions.js";
import { useObjectTablePrefetchScroll } from "../../components/browser/object-table/useObjectTablePrefetchScroll.js";
import {
  buildCorePrefixPageListOptions,
  buildCoreTabLifecycleOptions,
} from "./appBrowserCoreActionInputs.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { AppBrowserCoreState } from "./useAppBrowserCoreState.js";
import type { PrefixPageListActions } from "../prefixes/prefixPageListTypes.js";
import { usePrefixPageListActions } from "../prefixes/usePrefixPageListActions.js";

export interface AppBrowserPrefixCoreActions {
  onTableScroll(): void;
  prefixPageListActions: PrefixPageListActions;
  tabLifecycleActions: TabLifecycleActions;
}

export function useAppBrowserPrefixCoreActions(
  coreOptions: AppBrowserActionsOptions,
  { activeTab, page }: Pick<AppBrowserCoreState, "activeTab" | "page">,
): AppBrowserPrefixCoreActions {
  const prefixPageListActions = usePrefixPageListActions(
    buildCorePrefixPageListOptions(coreOptions, activeTab, page),
  );
  const onTableScroll = useObjectTablePrefetchScroll({
    canPrefetch: page.isTruncated && !page.loading,
    scrollElementRef: coreOptions.refs.tableRef,
    onPrefetch: () => void prefixPageListActions.prefetchNextPage(),
  });
  const tabLifecycleActions = useTabLifecycleActions(
    buildCoreTabLifecycleOptions(coreOptions, prefixPageListActions, activeTab),
  );

  return { onTableScroll, prefixPageListActions, tabLifecycleActions };
}
