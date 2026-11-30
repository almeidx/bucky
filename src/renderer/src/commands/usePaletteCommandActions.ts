import type { runPaletteAction } from "./paletteActions.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface PaletteCommandActions {
	runPaletteAction: typeof runPaletteAction;
}
