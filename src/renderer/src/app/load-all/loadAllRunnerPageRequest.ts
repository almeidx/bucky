import type { DialogSource } from "../../state/dialogSources.js";
import type { LoadAllRunnerDependencies } from "./loadAllTypes.js";
import type { LoadAllCancelState } from "../request-guards/requestGuards.js";
import type { LoadAllProgress } from "./loadAllRunnerProgress.js";

export function requestNextLoadAllPage(
  source: DialogSource,
  progress: LoadAllProgress,
  cancelState: LoadAllCancelState,
  { api, loadAllRequests }: LoadAllRunnerDependencies,
): ReturnType<LoadAllRunnerDependencies["api"]["listPrefix"]> {
  const requestId = loadAllRequests.nextLoadAllPageRequestId();
  loadAllRequests.setLoadAllPageRequest(cancelState, requestId, progress.rows.length);
  return api.listPrefix({
    connectionId: source.connectionId,
    bucket: source.bucket,
    prefix: source.prefix,
    continuationToken: progress.continuationToken,
    requestId,
  });
}
