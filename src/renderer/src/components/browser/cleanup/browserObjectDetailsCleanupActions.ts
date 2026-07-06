import type { HeadObjectDetails } from "../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";

export interface BrowserObjectDetailsCleanupActionsOptions {
  beginObjectDetailsRequest(): number;
  invalidateObjectDetailsRequest(): void;
  isCurrentObjectDetailsRequest(requestId: number): boolean;
  setInspector(update: ObjectDetailsUpdater<HeadObjectDetails>): void;
}

export interface BrowserObjectDetailsCleanupActions {
  beginObjectDetailsLoad(): number;
  clearInspectorDetails(): void;
  isCurrentObjectDetailsLoad(requestId: number): boolean;
}

export function createBrowserObjectDetailsCleanupActions({
  beginObjectDetailsRequest,
  invalidateObjectDetailsRequest,
  isCurrentObjectDetailsRequest,
  setInspector,
}: BrowserObjectDetailsCleanupActionsOptions): BrowserObjectDetailsCleanupActions {
  function beginObjectDetailsLoad(): number {
    const requestId = beginObjectDetailsRequest();
    setInspector(undefined);
    return requestId;
  }

  function clearInspectorDetails(): void {
    invalidateObjectDetailsRequest();
    setInspector(undefined);
  }

  function isCurrentObjectDetailsLoad(requestId: number): boolean {
    return isCurrentObjectDetailsRequest(requestId);
  }

  return {
    beginObjectDetailsLoad,
    clearInspectorDetails,
    isCurrentObjectDetailsLoad,
  };
}
