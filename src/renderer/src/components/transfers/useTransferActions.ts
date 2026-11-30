import type { confirmDownload, requestDownload } from "./downloadActions.js";
import type {
	confirmUpload,
	handleUploadDragLeave,
	handleUploadDragOver,
	handleUploadDrop,
	requestUpload,
} from "./uploadActions.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface TransferActions {
	chooseDownloadDestination: () => Promise<void>;
	chooseDownloadFileDestination: () => Promise<void>;
	confirmDownload: typeof confirmDownload;
	confirmUpload: typeof confirmUpload;
	handleUploadDragLeave: typeof handleUploadDragLeave;
	handleUploadDragOver: typeof handleUploadDragOver;
	handleUploadDrop: typeof handleUploadDrop;
	requestDownload: typeof requestDownload;
	requestUpload: typeof requestUpload;
}
