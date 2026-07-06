import type { BrowseTabState } from "../../../../shared/types.js";
import { runDirectJumpFromTab } from "./directJumpRunner.js";
import type {
  DirectJumpActions,
  DirectJumpRetryOptions,
  DirectJumpRunnerDependencies,
} from "./directJumpTypes.js";

interface DirectJumpActionsOptions extends DirectJumpRunnerDependencies {
  activeTab?: BrowseTabState;
}

export type { DirectJumpActions, DirectJumpRetryOptions } from "./directJumpTypes.js";

export function useDirectJumpActions(options: DirectJumpActionsOptions): DirectJumpActions {
  const { activeTab, ...dependencies } = options;

  async function jumpPath(path: string): Promise<void> {
    const tab = activeTab;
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
