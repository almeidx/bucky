import { userActionErrorMessage } from "../../utils/appHelpers.js";
import {
  cancelingLoadAllObjectPage,
  loadAllCancelFailureObjectPage,
} from "./loadAllStatusState.js";
import type { LoadAllActionApi } from "./loadAllActionTypes.js";
import type { LoadAllRunnerDependencies } from "./loadAllTypes.js";

interface LoadAllCancelActionOptions {
  api: Pick<LoadAllActionApi, "cancelListPrefixRequest">;
  loadAllRequests: LoadAllRunnerDependencies["loadAllRequests"];
  setObjectPage: LoadAllRunnerDependencies["setObjectPage"];
}

export function createCancelLoadAllAction({
  api,
  loadAllRequests,
  setObjectPage,
}: LoadAllCancelActionOptions) {
  return function cancelLoadAllRows(): void {
    const cancelState = loadAllRequests.cancelLoadAllRequest();
    if (!cancelState) {
      return;
    }
    if (cancelState.requestId) {
      void cancelListPrefixRequest(api, setObjectPage, cancelState.requestId, "Cancel load all");
    }
    setObjectPage(cancelingLoadAllObjectPage);
  };
}

async function cancelListPrefixRequest(
  api: Pick<LoadAllActionApi, "cancelListPrefixRequest">,
  setObjectPage: LoadAllRunnerDependencies["setObjectPage"],
  requestId: string,
  label: string,
): Promise<void> {
  try {
    await api.cancelListPrefixRequest(requestId);
  } catch (error) {
    setObjectPage((current) =>
      loadAllCancelFailureObjectPage(current, label, userActionErrorMessage(error)),
    );
  }
}
