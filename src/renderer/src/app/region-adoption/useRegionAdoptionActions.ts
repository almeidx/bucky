import { confirmRegionAdoption } from "./regionAdoption.js";
import { promptForRegionAdoption } from "./regionAdoptionPromptState.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface RegionAdoptionPromptActions {
	promptForRegionAdoption: typeof promptForRegionAdoption;
}

// TRANSITIONAL(untangle): remove with app/controller
export interface RegionAdoptionConfirmationActions {
	confirmRegionAdoption: typeof confirmRegionAdoption;
}

const regionAdoptionPromptActions: RegionAdoptionPromptActions = { promptForRegionAdoption };
const regionAdoptionConfirmationActions: RegionAdoptionConfirmationActions = { confirmRegionAdoption };

// TRANSITIONAL(untangle): remove with app/controller
export function useRegionAdoptionPromptActions(_options?: unknown): RegionAdoptionPromptActions {
	return regionAdoptionPromptActions;
}

// TRANSITIONAL(untangle): remove with app/controller
export function useRegionAdoptionConfirmationActions(_options?: unknown): RegionAdoptionConfirmationActions {
	return regionAdoptionConfirmationActions;
}
