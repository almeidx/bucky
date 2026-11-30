import { runPaletteAction } from "../../commands/paletteActions.js";
import type { PaletteCommandActions } from "../../commands/usePaletteCommandActions.js";

const paletteActions: PaletteCommandActions = { runPaletteAction };

// TRANSITIONAL(untangle): remove with app/controller
export function useAppInteractionEffects(_options?: unknown): PaletteCommandActions {
	return paletteActions;
}
