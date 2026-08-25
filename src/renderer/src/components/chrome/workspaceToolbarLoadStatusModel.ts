import { formatCount } from "../../../../shared/modelFormatting.js";
import type { LoadAllReason } from "../../app/load-all/loadAllTypes.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type { LoadAllRequestState } from "../../state/requestLifecycleStore.js";

export interface WorkspaceToolbarLoadStatusModel {
  loadAllAction?: WorkspaceToolbarLoadAllAction;
  loadedCountAriaLabel: string;
  loadedCountText: string;
}

interface WorkspaceToolbarLoadAllActionBase {
  ariaLabel: string;
  busy: boolean;
  disabled: boolean;
  label: string;
}

export type WorkspaceToolbarLoadAllAction = WorkspaceToolbarLoadAllActionBase &
  (
    | { kind: "cancel"; reason?: undefined }
    | {
        kind: "request";
        reason: LoadAllReason;
      }
  );

export interface WorkspaceToolbarLoadStatusModelOptions {
  filterText: string;
  loadAllRequest?: LoadAllRequestState;
  page: Pick<ObjectPageState, "fullyLoaded" | "isTruncated" | "rows">;
  visibleRowCount: number;
}

export function buildWorkspaceToolbarLoadStatusModel({
  filterText,
  loadAllRequest,
  page,
  visibleRowCount,
}: WorkspaceToolbarLoadStatusModelOptions): WorkspaceToolbarLoadStatusModel {
  const filtered = Boolean(filterText);
  const loadedCount = formatCount(page.rows.length);
  const visibleCount = formatCount(visibleRowCount);
  const loadedRowLabel = `${loadedCount} loaded ${page.rows.length === 1 ? "row" : "rows"}`;
  return {
    loadAllAction: loadAllActionForPage(page, filtered, loadAllRequest),
    loadedCountAriaLabel: filtered
      ? `${visibleCount} visible of ${loadedRowLabel}`
      : loadedRowLabel,
    loadedCountText: filtered ? `${visibleCount} / ${loadedCount}` : `${loadedCount} loaded`,
  };
}

function loadAllActionForPage(
  page: Pick<ObjectPageState, "fullyLoaded" | "isTruncated" | "rows">,
  filtered: boolean,
  loadAllRequest: LoadAllRequestState | undefined,
): WorkspaceToolbarLoadAllAction | undefined {
  if (loadAllRequest) {
    return {
      ariaLabel: loadAllRequest.canceling ? "Canceling load all rows" : "Cancel load all rows",
      busy: true,
      disabled: loadAllRequest.canceling,
      kind: "cancel",
      label: loadAllRequest.canceling ? "Canceling" : "Cancel load all",
    };
  }
  if (!page.isTruncated || page.fullyLoaded) {
    return undefined;
  }
  return {
    ariaLabel: filtered ? "Load all and filter" : "Load all rows",
    busy: false,
    disabled: false,
    kind: "request",
    label: filtered ? "Load all and filter" : "Load all",
    reason: filtered ? "filter" : "manual",
  };
}
