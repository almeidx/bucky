import { useThrottledCallback } from "@tanstack/react-pacer/throttler";
import { type RefObject, useRef } from "react";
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
import { getObjectPage } from "../../state/objectPageStore.js";
import { getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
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
  const { onTableScroll, prefixPageListActions, tabLifecycleActions } =
    useAppBrowserPrefixCoreActions(coreOptions);
  const { directJumpActions, objectDetailsActions } = useAppBrowserObjectCoreActions(coreOptions);
  const { browserNavigationActions, regionAdoptionActions, viewStateActions } =
    useAppBrowserNavigationCoreActions(coreOptions, {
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
): AppBrowserObjectCoreActions {
  const objectDetailsActions = useObjectDetailsActions(buildCoreObjectDetailsOptions(coreOptions));
  const directJumpActions = useDirectJumpActions(
    buildCoreDirectJumpOptions(coreOptions, objectDetailsActions),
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
): AppBrowserPrefixCoreActions {
  const prefixPageListActions = usePrefixPageListActions(
    buildCorePrefixPageListOptions(coreOptions),
  );
  const onTableScroll = useObjectTablePrefetchScroll({
    prefetchKey: () => {
      const page = getObjectPage();
      const activeTab = getRendererActiveTab();
      if (
        !activeTab?.connectionId ||
        !activeTab.bucket ||
        !page.continuationToken ||
        !page.isTruncated ||
        page.loading
      ) {
        return undefined;
      }
      return JSON.stringify([
        activeTab.id,
        activeTab.connectionId,
        activeTab.bucket,
        activeTab.prefix,
        page.continuationToken,
      ]);
    },
    scrollElementRef: coreOptions.refs.tableRef,
    onPrefetch: () => void prefixPageListActions.prefetchNextPage(),
  });
  const tabLifecycleActions = useTabLifecycleActions(
    buildCoreTabLifecycleOptions(coreOptions, prefixPageListActions),
  );

  return { onTableScroll, prefixPageListActions, tabLifecycleActions };
}

const OBJECT_TABLE_PREFETCH_THRESHOLD_PX = 320;
const OBJECT_TABLE_SCROLL_THROTTLE_MS = 50;

export interface ObjectTablePrefetchScrollOptions {
  prefetchKey(): string | undefined;
  scrollElementRef: RefObject<HTMLElement | null>;
  onPrefetch(): void;
}

export function useObjectTablePrefetchScroll({
  prefetchKey,
  scrollElementRef,
  onPrefetch,
}: ObjectTablePrefetchScrollOptions): () => void {
  const triggeredPrefetchKeyRef = useRef<string | undefined>(undefined);
  return useThrottledCallback(
    () => {
      const element = scrollElementRef.current;
      if (!element) {
        return;
      }
      const nearEnd =
        element.scrollTop + element.clientHeight >
        element.scrollHeight - OBJECT_TABLE_PREFETCH_THRESHOLD_PX;
      if (!nearEnd) {
        triggeredPrefetchKeyRef.current = undefined;
        return;
      }
      const key = prefetchKey();
      if (!key || triggeredPrefetchKeyRef.current === key) {
        return;
      }
      triggeredPrefetchKeyRef.current = key;
      onPrefetch();
    },
    {
      leading: true,
      trailing: true,
      wait: OBJECT_TABLE_SCROLL_THROTTLE_MS,
    },
  );
}
