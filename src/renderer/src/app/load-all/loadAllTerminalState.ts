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
    status: `Load all canceled after ${rows.length.toLocaleString()} loaded.`,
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
    status: `Loaded ${rows.length.toLocaleString()} rows; row soft ceiling reached.`,
    fullyLoaded: !isTruncated,
  };
}
