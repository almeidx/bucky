import type { DialogSource } from "../../state/dialogSources.js";
import { continueLoadAllRows } from "./loadAllContinuationRunner.js";
import type { LoadAllRunnerDependencies } from "./loadAllTypes.js";
import { stopForStaleLoadAllSource } from "./loadAllRunnerGuards.js";

export async function runLoadAllRows(
  source: DialogSource,
  dependencies: LoadAllRunnerDependencies,
): Promise<boolean> {
  if (stopForStaleLoadAllSource(source, dependencies)) {
    return false;
  }
  if (!dependencies.page.continuationToken || dependencies.page.loading) {
    return !dependencies.page.isTruncated;
  }
  return continueLoadAllRows(source, dependencies);
}
