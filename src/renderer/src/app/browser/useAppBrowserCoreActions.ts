import { useThrottledCallback } from "@tanstack/react-pacer/throttler";
import type { RefObject } from "react";
import {
  type ObjectDetailsActions,
  useObjectDetailsActions,
} from "../../components/browser/details/useObjectDetailsActions.js";
import type { BrowserNavigationActions } from "../../components/browser/navigation/useBrowserNavigationActions.js";
import type { ViewStateActions } from "../../components/browser/view-state/useViewStateActions.js";
import {
  type TabLifecycleActions,
  useTabLifecycleActions,
} from "../../components/chrome/useTabLifecycleActions.js";
import {
  type DirectJumpActions,
  useDirectJumpActions,
} from "../direct-jump/useDirectJumpActions.js";
import type { PrefixPageListActions } from "../prefixes/prefixPageListTypes.js";
import { usePrefixPageListActions } from "../prefixes/usePrefixPageListActions.js";
import type { RegionAdoptionConfirmationActions } from "../region-adoption/useRegionAdoptionActions.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import {
  buildCoreDirectJumpOptions,
  buildCoreObjectDetailsOptions,
  buildCorePrefixPageListOptions,
  buildCoreTabLifecycleOptions,
} from "./appBrowserCoreActionInputs.js";
import { type AppBrowserCoreState, useAppBrowserCoreState } from "./useAppBrowserCoreState.js";
import { useAppBrowserNavigationCoreActions } from "./useAppBrowserNavigationCoreActions.js";

export interface AppBrowserCoreActions {
  browserNavigationActions: BrowserNavigationActions;
  directJumpActions: DirectJumpActions;
  objectDetailsActions: ObjectDetailsActions;
  onTableScroll(): void;
  prefixPageListActions: PrefixPageListActions;
  regionAdoptionActions: RegionAdoptionConfirmationActions;
  tabLifecycleActions: TabLifecycleActions;
  viewStateActions: ViewStateActions;
}

export function useAppBrowserCoreActions({
  refs,
  ...options
}: AppBrowserActionsOptions): AppBrowserCoreActions {
  const coreOptions = { refs, ...options };
  const coreState = useAppBrowserCoreState();
  const { onTableScroll, prefixPageListActions, tabLifecycleActions } =
    useAppBrowserPrefixCoreActions(coreOptions, coreState);
  const { directJumpActions, objectDetailsActions } = useAppBrowserObjectCoreActions(
    coreOptions,
    coreState,
  );
  const { browserNavigationActions, regionAdoptionActions, viewStateActions } =
    useAppBrowserNavigationCoreActions(coreOptions, coreState, {
      directJumpActions,
      objectDetailsActions,
      prefixPageListActions,
    });

  return {
    browserNavigationActions,
    directJumpActions,
    objectDetailsActions,
    onTableScroll,
    prefixPageListActions,
    regionAdoptionActions,
    tabLifecycleActions,
    viewStateActions,
  };
}

export interface AppBrowserObjectCoreActions {
  directJumpActions: DirectJumpActions;
  objectDetailsActions: ObjectDetailsActions;
}

export function useAppBrowserObjectCoreActions(
  coreOptions: AppBrowserActionsOptions,
  { activeTab }: Pick<AppBrowserCoreState, "activeTab">,
): AppBrowserObjectCoreActions {
  const objectDetailsActions = useObjectDetailsActions(
    buildCoreObjectDetailsOptions(coreOptions, activeTab),
  );
  const directJumpActions = useDirectJumpActions(
    buildCoreDirectJumpOptions(coreOptions, objectDetailsActions, activeTab),
  );

  return { directJumpActions, objectDetailsActions };
}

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

const OBJECT_TABLE_PREFETCH_THRESHOLD_PX = 320;
const OBJECT_TABLE_SCROLL_THROTTLE_MS = 50;

export interface ObjectTablePrefetchScrollOptions {
  canPrefetch: boolean;
  scrollElementRef: RefObject<HTMLElement | null>;
  onPrefetch(): void;
}

export function useObjectTablePrefetchScroll({
  canPrefetch,
  scrollElementRef,
  onPrefetch,
}: ObjectTablePrefetchScrollOptions): () => void {
  return useThrottledCallback(
    () => {
      const element = scrollElementRef.current;
      if (!element || !canPrefetch) {
        return;
      }
      if (
        element.scrollTop + element.clientHeight >
        element.scrollHeight - OBJECT_TABLE_PREFETCH_THRESHOLD_PX
      ) {
        onPrefetch();
      }
    },
    {
      leading: true,
      trailing: true,
      wait: OBJECT_TABLE_SCROLL_THROTTLE_MS,
    },
  );
}
