import { createContext, useContext } from "react";

export const AppContextMenuLayerContext = createContext(false);

/** Whether the caller renders under an `AppContextMenuLayer`. Triggers outside one render without a menu. */
export function useInAppContextMenuLayer(): boolean {
	return useContext(AppContextMenuLayerContext);
}
