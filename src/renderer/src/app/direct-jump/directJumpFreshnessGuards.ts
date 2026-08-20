import type { AppState } from "../../../../shared/types.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { isActiveDialogSourceInState } from "../../state/dialogSourceStateGuards.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { staleDirectJumpObjectPage } from "./directJumpState.js";
import type { DirectJumpRunnerDependencies } from "./directJumpTypes.js";

type DirectJumpFreshnessDependencies = Pick<
  DirectJumpRunnerDependencies,
  "directJumpRequests" | "latestActiveTab" | "setObjectPage"
>;

function showStaleDirectJumpStatus(
  setObjectPage: DirectJumpRunnerDependencies["setObjectPage"],
): void {
  setObjectPage(staleDirectJumpObjectPage);
}

export function isFreshDirectJump(
  dependencies: DirectJumpFreshnessDependencies,
  requestId: number,
  source: DialogSource,
): boolean {
  if (!dependencies.directJumpRequests.isCurrentDirectJumpRequest(requestId)) {
    return false;
  }
  if (!isActiveDialogSource(dependencies.latestActiveTab(), source)) {
    showStaleDirectJumpStatus(dependencies.setObjectPage);
    return false;
  }
  return true;
}

export function isFreshReturnedDirectJumpState(
  dependencies: DirectJumpFreshnessDependencies,
  requestId: number,
  source: DialogSource,
  state: AppState,
  targetSource: DialogSource,
): boolean {
  if (!isFreshDirectJump(dependencies, requestId, source)) {
    return false;
  }
  if (!isActiveDialogSourceInState(state, targetSource)) {
    showStaleDirectJumpStatus(dependencies.setObjectPage);
    return false;
  }
  return true;
}
