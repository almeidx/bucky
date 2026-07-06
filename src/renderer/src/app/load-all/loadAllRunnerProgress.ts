import type { ObjectRow } from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { mergeRows } from "../state/appCollectionState.js";
import type { LoadAllRunnerDependencies } from "./loadAllTypes.js";

type LoadAllPageResult = Awaited<ReturnType<LoadAllRunnerDependencies["api"]["listPrefix"]>>;

export interface LoadAllProgress {
  continuationToken: string | undefined;
  isTruncated: boolean;
  rows: ObjectRow[];
  status: string | undefined;
}

export function loadAllProgressFromPage(page: ObjectPageState): LoadAllProgress {
  return {
    rows: page.rows,
    continuationToken: page.continuationToken,
    isTruncated: page.isTruncated,
    status: page.status,
  };
}

export function mergeLoadAllProgress(
  progress: LoadAllProgress,
  result: LoadAllPageResult,
): LoadAllProgress {
  return {
    rows: mergeRows(progress.rows, result.rows),
    continuationToken: result.continuationToken,
    isTruncated: result.isTruncated,
    status: result.statusMessage,
  };
}
