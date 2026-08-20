import type { BrowseTabState } from "../../../../shared/types.js";
import { runDirectJumpFromTab } from "./directJumpRunner.js";
import type {
  DirectJumpActions,
  DirectJumpRetryOptions,
  DirectJumpRunnerDependencies,
} from "./directJumpTypes.js";

export type { DirectJumpActions, DirectJumpRetryOptions } from "./directJumpTypes.js";

export function useDirectJumpActions(
  dependencies: DirectJumpRunnerDependencies,
): DirectJumpActions {
  async function jumpPath(path: string): Promise<void> {
    const tab = dependencies.latestActiveTab();
    if (!tab?.connectionId || !tab.bucket) {
      return;
    }
    await jumpPathFromTab(tab, path);
  }

  async function jumpPathFromTab(
    tab: BrowseTabState,
    path: string,
    retryOptions: DirectJumpRetryOptions = {},
  ): Promise<void> {
    await runDirectJumpFromTab(tab, path, retryOptions, dependencies);
  }

  return { jumpPath, jumpPathFromTab };
}
