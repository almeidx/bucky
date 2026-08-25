import type {
  BrowseTabState,
  ListPrefixResult,
  RendererSnapshot,
} from "../../../../shared/types.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";
import { refreshedPrefixObjectPage } from "../prefixes/prefixRefreshState.js";
import {
  isStartupPrefixSourceActive,
  showStaleStartupPrefixStatus,
  type StartupPrefixSource,
} from "./startupPrefixActivationGuards.js";
import { persistStartupPrefixTabState } from "./startupPrefixTabPersistence.js";
import type { StartupPrefixRunnerDependencies } from "./startupPrefixRunnerTypes.js";

export function startStartupPrefixLoading({
  setObjectPage,
}: Pick<StartupPrefixRunnerDependencies, "setObjectPage">): void {
  setObjectPage((current) => ({ ...current, loading: true, status: "Loading prefix." }));
}

export async function handleStartupPrefixLoadSuccess({
  active,
  cancelState,
  dependencies,
  next,
  result,
  startupSource,
}: {
  active: BrowseTabState;
  cancelState: PageListCancelState;
  dependencies: StartupPrefixRunnerDependencies;
  next: RendererSnapshot;
  result: ListPrefixResult;
  startupSource: StartupPrefixSource;
}): Promise<void> {
  const {
    isRowSoftCeilingReached,
    latestActiveTab,
    openRowSoftCeilingDialog,
    pageListRequests,
    setCanceledPageList,
    setObjectPage,
  } = dependencies;
  if (!pageListRequests.isCurrentPageListRequest(cancelState)) {
    return;
  }
  if (!isStartupPrefixSourceActive(latestActiveTab, startupSource)) {
    showStaleStartupPrefixStatus({ setObjectPage });
    return;
  }
  if (cancelState.canceled) {
    setCanceledPageList(cancelState);
    return;
  }
  const reachedCeiling = isRowSoftCeilingReached(
    result.rows.length,
    result.isTruncated,
    next.config.rowSoftCeiling,
  );
  setObjectPage(refreshedPrefixObjectPage(result, reachedCeiling));
  if (reachedCeiling) {
    openRowSoftCeilingDialog(result.rows.length, next.config.rowSoftCeiling);
  }
  await persistStartupPrefixTabState({
    active,
    cancelState,
    dependencies,
    rows: result.rows,
    startupSource,
  });
}
