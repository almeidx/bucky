import type { setDiagnosticsOpen, setInspectorOpen, toggleInspector, toggleTransferDrawer } from "./workspaceLayout.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface LayoutActions {
	setDiagnosticsOpen: typeof setDiagnosticsOpen;
	setInspectorOpen: typeof setInspectorOpen;
	toggleInspector: typeof toggleInspector;
	toggleTransferDrawer: typeof toggleTransferDrawer;
}
