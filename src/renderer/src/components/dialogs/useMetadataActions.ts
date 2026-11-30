import { confirmMetadata } from "./objectDetailSubmit.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface MetadataActions {
	confirmMetadata: () => Promise<void>;
}

// TRANSITIONAL(untangle): remove with app/controller
export function useMetadataActions(_options?: unknown): MetadataActions {
	return { confirmMetadata };
}
