import { type DirectJumpActions, directJumpDepsOf } from "../direct-jump/useDirectJumpActions.js";
import type { PrefixPageListActions } from "../prefixes/prefixPageListTypes.js";
import { prefixListingDepsOf } from "../prefixes/usePrefixPageListActions.js";
import { confirmRegionAdoption } from "./regionAdoption.js";
import { promptForRegionAdoption } from "./regionAdoptionPromptState.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface RegionAdoptionPromptActions {
	promptForRegionAdoption: typeof promptForRegionAdoption;
}

// TRANSITIONAL(untangle): remove with app/controller
export interface RegionAdoptionConfirmationActions {
	confirmRegionAdoption: () => Promise<void>;
}

const regionAdoptionPromptActions: RegionAdoptionPromptActions = { promptForRegionAdoption };

// TRANSITIONAL(untangle): remove with app/controller
export function useRegionAdoptionPromptActions(_options?: unknown): RegionAdoptionPromptActions {
	return regionAdoptionPromptActions;
}

// TRANSITIONAL(untangle): remove with app/controller. The controller passes the
// bound retry actions, not what they still receive from features that are not
// module functions yet, so that is recovered from them.
export function useRegionAdoptionConfirmationActions({
	jumpPathFromTab,
	refreshPrefix,
}: {
	jumpPathFromTab: DirectJumpActions["jumpPathFromTab"];
	refreshPrefix: PrefixPageListActions["refreshPrefix"];
}): RegionAdoptionConfirmationActions {
	return {
		confirmRegionAdoption: () =>
			confirmRegionAdoption({ ...directJumpDepsOf(jumpPathFromTab), ...prefixListingDepsOf(refreshPrefix) }),
	};
}
