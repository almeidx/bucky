import { estimateLoadAll } from "../../../../shared/modelPlans.js";
import type { LoadAllReason } from "../../app/load-all/loadAllTypes.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type { LoadAllRequestState } from "../../state/requestLifecycleStore.js";

export interface WorkspaceToolbarLoadStatusModel {
  loadAllAction?: WorkspaceToolbarLoadAllAction;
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
        description?: string;
        kind: "request";
        reason: LoadAllReason;
        title: string;
      }
  );

export interface WorkspaceToolbarLoadStatusModelOptions {
  filterText: string;
  loadAllRequest?: LoadAllRequestState;
  page: Pick<ObjectPageState, "fullyLoaded" | "isTruncated" | "rows">;
}

export function buildWorkspaceToolbarLoadStatusModel({
  filterText,
  loadAllRequest,
  page,
}: WorkspaceToolbarLoadStatusModelOptions): WorkspaceToolbarLoadStatusModel {
  return {
    loadAllAction: loadAllActionForPage(page, Boolean(filterText.trim()), loadAllRequest),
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
  const estimate = estimateLoadAll(page.rows.length, page.isTruncated).message;
  return {
    description: filtered
      ? "Filter searches loaded rows only. Load all rows to include any remaining matches."
      : undefined,
    ariaLabel: filtered ? "Load all rows to expand filter results" : "Load all rows",
    busy: false,
    disabled: false,
    kind: "request",
    label: "Load all",
    reason: filtered ? "filter" : "manual",
    title: filtered ? `Filter searches loaded rows only. ${estimate}` : estimate,
  };
}
