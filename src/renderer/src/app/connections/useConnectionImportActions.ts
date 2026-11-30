import type { importCandidate, loadImportCandidates } from "./connectionImport.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface ConnectionImportActions {
	importCandidate: typeof importCandidate;
	loadImportCandidates: typeof loadImportCandidates;
}
