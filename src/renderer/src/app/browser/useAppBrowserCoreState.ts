import { useObjectPageState, type ObjectPageState } from "../../state/objectPageStore.js";

export interface AppBrowserCoreState {
  page: ObjectPageState;
}

export function useAppBrowserCoreState(): AppBrowserCoreState {
  return { page: useObjectPageState() };
}
