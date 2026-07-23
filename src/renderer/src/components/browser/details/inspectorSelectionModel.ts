import type { ConnectionId, HeadObjectDetails, ObjectRow } from "../../../../../shared/types.js";
import type { ObjectDetailsRequestState } from "../../../state/requestLifecycleStore.js";

interface InspectorSelectionModelOptions {
  bucket?: string;
  connectionId?: ConnectionId;
  details?: HeadObjectDetails;
  request?: ObjectDetailsRequestState;
  selectedRows: ObjectRow[];
}

export type InspectorSelectionModel =
  | { kind: "empty" }
  | { kind: "selection" }
  | { kind: "loading"; key: string }
  | { kind: "error"; key: string; message: string }
  | { kind: "details"; details: HeadObjectDetails };

export function buildInspectorSelectionModel({
  bucket,
  connectionId,
  details,
  request,
  selectedRows,
}: InspectorSelectionModelOptions): InspectorSelectionModel {
  if (selectedRows.length === 0) {
    return { kind: "empty" };
  }

  const selectedRow = selectedRows.length === 1 ? selectedRows[0] : undefined;
  if (!selectedRow || selectedRow.type === "prefix") {
    return { kind: "selection" };
  }

  if (requestMatchesSelection(request, connectionId, bucket, selectedRow)) {
    return request.status === "error"
      ? { key: selectedRow.key, kind: "error", message: request.message }
      : { key: selectedRow.key, kind: "loading" };
  }

  if (details && details.bucket === bucket && details.key === selectedRow.key) {
    return { details, kind: "details" };
  }

  return { kind: "selection" };
}

export function matchingInspectorDetails(
  activeTab: { bucket?: string; connectionId?: ConnectionId } | undefined,
  selectedRows: ObjectRow[],
  details: HeadObjectDetails | undefined,
  request?: ObjectDetailsRequestState,
): HeadObjectDetails | undefined {
  const selectedRow = selectedRows.length === 1 ? selectedRows[0] : undefined;
  return selectedRow &&
    selectedRow.type !== "prefix" &&
    !requestMatchesSelection(request, activeTab?.connectionId, activeTab?.bucket, selectedRow) &&
    details &&
    details.bucket === activeTab?.bucket &&
    details.key === selectedRow.key
    ? details
    : undefined;
}

function requestMatchesSelection(
  request: ObjectDetailsRequestState | undefined,
  connectionId: ConnectionId | undefined,
  bucket: string | undefined,
  selectedRow: ObjectRow,
): request is ObjectDetailsRequestState {
  return Boolean(
    request &&
    request.connectionId === connectionId &&
    request.bucket === bucket &&
    request.key === selectedRow.key,
  );
}
