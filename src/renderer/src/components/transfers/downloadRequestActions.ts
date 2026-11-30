import type { requestDownload } from "./downloadActions.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface DownloadRequestActions {
	requestDownload: typeof requestDownload;
}
