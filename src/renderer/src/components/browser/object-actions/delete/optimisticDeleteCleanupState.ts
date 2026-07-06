import type {
  AppState,
  BrowseTabState,
  HeadObjectDetails,
} from "../../../../../../shared/types.js";
import { isObjectKeyDeletedByRequest } from "../../../../app/state/appCollectionState.js";
import type { OptimisticDeleteSelectionPatch } from "./optimisticDeletePlanState.js";

export function optimisticDeleteInspectorDetails(
  current: HeadObjectDetails | undefined,
  deletedKeySet: ReadonlySet<string>,
  prefixes: readonly string[],
): HeadObjectDetails | undefined {
  return current && isObjectKeyDeletedByRequest(current.key, deletedKeySet, prefixes)
    ? undefined
    : current;
}

export function patchTabSelectionInState(
  state: AppState,
  tabIdToPatch: BrowseTabState["id"],
  patch: OptimisticDeleteSelectionPatch,
): AppState {
  return {
    ...state,
    tabs: state.tabs.map((item) => (item.id === tabIdToPatch ? { ...item, ...patch } : item)),
  };
}
