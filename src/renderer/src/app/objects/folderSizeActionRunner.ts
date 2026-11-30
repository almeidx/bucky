import type { calculateFolderSize } from "./folderSize.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface FolderSizeActions {
	calculateFolderSize: typeof calculateFolderSize;
}
