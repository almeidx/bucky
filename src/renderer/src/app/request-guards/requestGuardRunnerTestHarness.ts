import { vi } from "vitest";
import type {
  LoadAllRequestState,
  PageListRequestState,
} from "../../state/requestLifecycleStore.js";
import { createRequestGuards } from "./requestGuardRunner.js";
import type {
  LoadAllRequestUpdater,
  PageListRequestUpdater,
  RequestGuardsOptions,
} from "./requestGuardTypes.js";

export function createRequestGuardHarness() {
  let loadAllRequest: LoadAllRequestState | undefined;
  let pageListRequest: PageListRequestState | undefined;
  const setLoadAllRequest = vi.fn<RequestGuardsOptions["setLoadAllRequest"]>((update) => {
    loadAllRequest = applyLoadAllRequestUpdate(loadAllRequest, update);
  });
  const setPageListRequest = vi.fn<RequestGuardsOptions["setPageListRequest"]>((update) => {
    pageListRequest = applyPageListRequestUpdate(pageListRequest, update);
  });
  const guards = createRequestGuards({ setLoadAllRequest, setPageListRequest });

  return {
    guards,
    setLoadAllRequest,
    setPageListRequest,
    get loadAllRequest() {
      return loadAllRequest;
    },
    get pageListRequest() {
      return pageListRequest;
    },
  };
}

function applyLoadAllRequestUpdate(
  current: LoadAllRequestState | undefined,
  update: LoadAllRequestUpdater,
): LoadAllRequestState | undefined {
  return typeof update === "function" ? update(current) : update;
}

function applyPageListRequestUpdate(
  current: PageListRequestState | undefined,
  update: PageListRequestUpdater,
): PageListRequestState | undefined {
  return typeof update === "function" ? update(current) : update;
}
