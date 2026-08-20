import { formatCount } from "../../../../shared/modelFormatting.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import type { LoadAllCancelState } from "../request-guards/requestGuards.js";
import type { LoadAllPageSnapshot } from "./loadAllPageSnapshots.js";
import type { LoadAllProgress } from "./loadAllRunnerProgress.js";
import { staleLoadAllObjectPage } from "./loadAllStatusState.js";
import type { LoadAllRunnerDependencies } from "./loadAllTypes.js";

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

function showStaleLoadAllStatus({
  setObjectPage,
}: {
  setObjectPage: LoadAllRunnerDependencies["setObjectPage"];
}): void {
  setObjectPage(staleLoadAllObjectPage);
}

export function canceledLoadAllObjectPage({
  continuationToken,
  isTruncated,
  rows,
}: LoadAllPageSnapshot): ObjectPageState {
  return {
    rows,
    continuationToken,
    isTruncated,
    loading: false,
    status: `Load all canceled after ${formatCount(rows.length)} loaded.`,
    fullyLoaded: !isTruncated,
  };
}

export function loadAllSoftCeilingObjectPage({
  continuationToken,
  isTruncated,
  rows,
}: LoadAllPageSnapshot): ObjectPageState {
  return {
    rows,
    continuationToken,
    isTruncated,
    loading: false,
    status: `Loaded ${formatCount(rows.length)} rows; row soft ceiling reached.`,
    fullyLoaded: !isTruncated,
  };
}
