import type { BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import { startupPrefixSourceFromTab } from "./startupPrefixActivationGuards.js";
import { handleStartupPrefixLoadFailure } from "./startupPrefixLoadFailure.js";
import {
  handleStartupPrefixLoadSuccess,
  startStartupPrefixLoading,
} from "./startupPrefixLoadSuccess.js";
import type { StartupPrefixRunnerDependencies } from "./startupPrefixRunnerTypes.js";

export type { StartupPrefixRunnerDependencies } from "./startupPrefixRunnerTypes.js";

export async function runStartupPrefixLoad(
  active: BrowseTabState,
  next: RendererSnapshot,
  dependencies: StartupPrefixRunnerDependencies,
): Promise<void> {
  const { api, pageListRequests, setObjectPage } = dependencies;
  if (!active.connectionId || !active.bucket) {
    return;
  }
  const startupSource = startupPrefixSourceFromTab(active);
  const cancelState = pageListRequests.beginPageListRequest("refresh", {
    allowRefreshSupersession: true,
  });
  startStartupPrefixLoading({ setObjectPage });
  try {
    const result = await api.listPrefix({
      connectionId: active.connectionId,
      bucket: active.bucket,
      prefix: active.prefix,
      requestId: cancelState.requestId,
    });
    await handleStartupPrefixLoadSuccess({
      active,
      cancelState,
      dependencies,
      next,
      result,
      startupSource,
    });
  } catch (error) {
    handleStartupPrefixLoadFailure({
      active,
      cancelState,
      dependencies,
      error,
      next,
      startupSource,
    });
  } finally {
    pageListRequests.finishPageListRequest(cancelState);
  }
}
