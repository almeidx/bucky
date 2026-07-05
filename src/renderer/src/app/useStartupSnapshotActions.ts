import { useRef } from "react";
import { useStartupPrefixLoader } from "./useStartupPrefixLoader.js";
import { createStartupInitialSnapshotLoader } from "./startupInitialSnapshotLoader.js";
import { useStartupSnapshotListeners } from "./useStartupSnapshotListeners.js";
import type { StartupSnapshotActionsOptions } from "./startupSnapshotTypes.js";

export interface StartupSnapshotActions {
  loadInitialSnapshot(): Promise<void>;
}

export function useStartupSnapshotActions({
  api,
  applySnapshot,
  applyTabState,
  isAppMounted,
  isRowSoftCeilingReached,
  latestActiveTab,
  loadBuckets,
  loadBucketsWithVisibleBucket,
  openRowSoftCeilingDialog,
  pageListRequests,
  setCanceledPageList,
  setDialog,
  setObjectPage,
  setReports,
  setStartupError,
  setTransfers,
}: StartupSnapshotActionsOptions): StartupSnapshotActions {
  const startupSnapshotRequestRef = useRef(0);
  const { loadStartupPrefix } = useStartupPrefixLoader({
    api,
    applyTabState,
    isRowSoftCeilingReached,
    latestActiveTab,
    openRowSoftCeilingDialog,
    pageListRequests,
    setCanceledPageList,
    setDialog,
    setObjectPage,
  });

  function beginStartupSnapshotRequest(): number {
    startupSnapshotRequestRef.current += 1;
    return startupSnapshotRequestRef.current;
  }

  function invalidateStartupSnapshotRequest(): void {
    startupSnapshotRequestRef.current += 1;
  }

  function isCurrentStartupSnapshotRequest(requestId: number): boolean {
    return isAppMounted() && startupSnapshotRequestRef.current === requestId;
  }

  const loadInitialSnapshot = createStartupInitialSnapshotLoader({
    api,
    applySnapshot,
    beginStartupSnapshotRequest,
    isCurrentStartupSnapshotRequest,
    loadBuckets,
    loadBucketsWithVisibleBucket,
    loadStartupPrefix,
    setObjectPage,
    setReports,
    setStartupError,
    setTransfers,
  });

  useStartupSnapshotListeners({
    api,
    applySnapshot,
    invalidateStartupSnapshotRequest,
    isAppMounted,
    loadInitialSnapshot,
    setReports,
    setTransfers,
  });

  return { loadInitialSnapshot };
}
