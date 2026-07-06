import type { ComponentProps } from "react";
import { getBuckyApi } from "../../buckyApi.js";
import { buildAppShellProps } from "../../components/app/appRenderProps.js";
import type { AppShell } from "../../components/app/AppShell.js";
import { useThemeModeSync } from "../../state/themeModeStore.js";
import { useAppControllerActions } from "./useAppControllerActions.js";
import { useAppControllerState } from "./useAppControllerState.js";

type AppShellProps = ComponentProps<typeof AppShell>;

type AppController =
  | {
      kind: "boot";
      onRetry(): void;
    }
  | {
      kind: "ready";
      shellProps: AppShellProps;
    };

export function useAppController(): AppController {
  const api = getBuckyApi();
  useThemeModeSync();
  const controllerState = useAppControllerState();
  const { loadInitialSnapshot, shellActions } = useAppControllerActions({
    api,
    browserRequests: controllerState.browserRequests,
    refs: controllerState.refs,
    store: controllerState.store,
  });

  function retryStartup(): void {
    void loadInitialSnapshot();
  }

  if (!controllerState.ready) {
    return { kind: "boot", onRetry: retryStartup };
  }

  return {
    kind: "ready",
    shellProps: buildAppShellProps({
      refs: controllerState.refs,
      actions: shellActions,
    }),
  };
}
