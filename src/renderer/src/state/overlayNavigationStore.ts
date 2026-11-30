import { useSelector } from "@tanstack/react-store";
import { sessionStore } from "./appSession.js";

// The navigation sheet a narrow window shows in place of the docked sidebar.
// It is store state rather than the shell's own because actions elsewhere
// dismiss it. It is only ever open in that layout.
export const overlayNavigationStore = sessionStore({ open: false }, (store) => ({
	setOpen(open: boolean): void {
		store.setState((state) => (state.open === open ? state : { open }));
	},
}));

export function setOverlayNavigationOpen(open: boolean): void {
	overlayNavigationStore.actions.setOpen(open);
}

/** Dismisses the overlay navigation sheet; does nothing while the sidebar is docked. */
export function closeOverlayNavigation(): void {
	overlayNavigationStore.actions.setOpen(false);
}

export function useOverlayNavigationOpen(): boolean {
	return useSelector(overlayNavigationStore, (state) => state.open);
}
