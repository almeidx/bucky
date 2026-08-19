import { buildAppControllerCoreActionsOptions } from "./appControllerRootCoreActionInputs.js";
import { buildAppControllerDomainActionsOptions } from "./appControllerRootDomainActionInputs.js";
import { buildAppControllerShellActionsInput } from "./appControllerRootShellActionInputs.js";
import { buildAppControllerSurfaceActionsOptions } from "./appControllerRootSurfaceActionInputs.js";
import type { AppControllerActionsOptions } from "./appControllerActionTypes.js";
import {
  buildAppControllerShellActions,
  type AppControllerShellActions,
} from "./appControllerShellActions.js";
import { useAppControllerCoreActions } from "./useAppControllerCoreActions.js";
import { useAppControllerDomainActions } from "./useAppControllerDomainActions.js";
import { useAppControllerSurfaceActions } from "./useAppControllerSurfaceActions.js";

export interface AppControllerActions {
  loadInitialSnapshot(): Promise<void>;
  shellActions: AppControllerShellActions;
}

export function useAppControllerActions({
  api,
  browserRequests,
  refs,
  store,
}: AppControllerActionsOptions): AppControllerActions {
  const coreActions = useAppControllerCoreActions(
    buildAppControllerCoreActionsOptions({
      api,
      browserRequests,
      refs,
      store,
    }),
  );
  const domainActions = useAppControllerDomainActions(
    buildAppControllerDomainActionsOptions(
      {
        api,
        browserRequests,
        store,
      },
      coreActions,
    ),
  );
  const surfaceActions = useAppControllerSurfaceActions(
    buildAppControllerSurfaceActionsOptions(
      { api, browserRequests, refs },
      coreActions,
      domainActions,
    ),
  );
  const { loadInitialSnapshot } = coreActions;

  return {
    loadInitialSnapshot,
    shellActions: buildAppControllerShellActions(
      buildAppControllerShellActionsInput(coreActions, domainActions, surfaceActions),
    ),
  };
}
