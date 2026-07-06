import type { AppConnectionActionBuilderOptions } from "./appConnectionActionTypes.js";
import type { useConnectionCommandActions } from "./useConnectionCommandActions.js";

type ConnectionCommandOptions = Parameters<typeof useConnectionCommandActions>[0];

export function buildConnectionCommandOptions({
  activeTab,
  bucketActions,
  setters,
}: AppConnectionActionBuilderOptions): ConnectionCommandOptions {
  return {
    activeTab,
    loadBuckets: bucketActions.loadBuckets,
    setDialog: setters.setDialog,
  };
}
