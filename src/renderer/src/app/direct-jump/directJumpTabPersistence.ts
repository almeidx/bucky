import type { AppState, BrowseTabState, DirectJumpResult } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { directJumpResultPlan, failedDirectJumpTabUpdateObjectPage } from "./directJumpState.js";
import { isFreshDirectJump, isFreshReturnedDirectJumpState } from "./directJumpFreshnessGuards.js";
import type { DirectJumpResultPlan } from "./directJumpResultPlanState.js";
import type { DirectJumpRunnerDependencies } from "./directJumpTypes.js";

interface DirectJumpTabPersistenceOptions {
  dependencies: DirectJumpRunnerDependencies;
  requestId: number;
  result: DirectJumpResult;
  source: DialogSource;
  tab: BrowseTabState;
}

export async function persistDirectJumpTabState({
  dependencies,
  requestId,
  result,
  source,
  tab,
}: DirectJumpTabPersistenceOptions): Promise<DirectJumpResultPlan | undefined> {
  const resultPlan = directJumpResultPlan(tab, source, result);
  let state: AppState;
  try {
    state = await dependencies.api.updateTab(resultPlan.nextTab);
  } catch (error) {
    if (isFreshDirectJump(dependencies, requestId, source)) {
      dependencies.setObjectPage(failedDirectJumpTabUpdateObjectPage(error));
    }
    return undefined;
  }
  if (
    !isFreshReturnedDirectJumpState(dependencies, requestId, source, state, resultPlan.targetSource)
  ) {
    return undefined;
  }
  dependencies.applyTabState(state);
  return resultPlan;
}
