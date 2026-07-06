import { isActiveDialogSource } from "../../utils/appHelpers.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { staleLoadAllObjectPage } from "./loadAllStatusState.js";
import { canceledLoadAllObjectPage, loadAllSoftCeilingObjectPage } from "./loadAllTerminalState.js";
import type { LoadAllRunnerDependencies } from "./loadAllTypes.js";
import type { LoadAllCancelState } from "../request-guards/requestGuards.js";
import type { LoadAllProgress } from "./loadAllRunnerProgress.js";

type LoadAllStatusDependencies = Pick<
  LoadAllRunnerDependencies,
  "latestActiveTab" | "openRowSoftCeilingDialog" | "setObjectPage" | "isRowSoftCeilingReached"
>;

export function stopForSupersededLoadAllRequest(
  cancelState: LoadAllCancelState,
  { loadAllRequests }: Pick<LoadAllRunnerDependencies, "loadAllRequests">,
): boolean {
  return !loadAllRequests.isCurrentLoadAllRequest(cancelState);
}

export function stopForCanceledLoadAllRequest(
  progress: LoadAllProgress,
  cancelState: LoadAllCancelState,
  { setObjectPage }: Pick<LoadAllRunnerDependencies, "setObjectPage">,
): boolean {
  if (!cancelState.canceled) {
    return false;
  }
  setObjectPage(canceledLoadAllObjectPage(progress));
  return true;
}

export function stopForRowSoftCeiling(
  progress: LoadAllProgress,
  { isRowSoftCeilingReached, openRowSoftCeilingDialog, setObjectPage }: LoadAllStatusDependencies,
): boolean {
  if (!isRowSoftCeilingReached(progress.rows.length, progress.isTruncated)) {
    return false;
  }
  setObjectPage(loadAllSoftCeilingObjectPage(progress));
  openRowSoftCeilingDialog(progress.rows.length);
  return true;
}

export function stopForStaleLoadAllSource(
  source: DialogSource,
  { latestActiveTab, setObjectPage }: LoadAllStatusDependencies,
): boolean {
  if (isActiveDialogSource(latestActiveTab(), source)) {
    return false;
  }
  showStaleLoadAllStatus({ setObjectPage });
  return true;
}

export function showStaleLoadAllStatus({
  setObjectPage,
}: {
  setObjectPage: LoadAllRunnerDependencies["setObjectPage"];
}): void {
  setObjectPage(staleLoadAllObjectPage);
}
