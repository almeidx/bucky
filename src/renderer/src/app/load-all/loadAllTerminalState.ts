import { formatCount } from "../../../../shared/model.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type { LoadAllPageSnapshot } from "./loadAllPageSnapshots.js";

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
