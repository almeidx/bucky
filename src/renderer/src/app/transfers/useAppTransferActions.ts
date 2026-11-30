import {
	chooseDownloadDestination,
	confirmDownload,
	requestDownload,
} from "../../components/transfers/downloadActions.js";
import {
	cancelOperation,
	cancelTransfer,
	copyTransferLocalPath,
	exportOperationReport,
	openTransferLocalPath,
	retryOperation,
	retryTransfer,
	revealTransferLocalPath,
	usePendingTransferActionKeys,
} from "../../components/transfers/transferActivityActions.js";
import {
	confirmUpload,
	handleUploadDragLeave,
	handleUploadDragOver,
	handleUploadDrop,
	requestUpload,
} from "../../components/transfers/uploadActions.js";
import type { TransferActions } from "../../components/transfers/useTransferActions.js";
import type { TransferActivityActions } from "../../components/transfers/useTransferActivityActions.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface AppTransferActions extends TransferActions {
	activityActions: TransferActivityActions;
}

function chooseDownloadDirectoryDestination(): Promise<void> {
	return chooseDownloadDestination("directory");
}

function chooseDownloadFileDestination(): Promise<void> {
	return chooseDownloadDestination("file");
}

// TRANSITIONAL(untangle): remove with app/controller
export function useAppTransferActions(_options?: unknown): AppTransferActions {
	const pendingActionKeys = usePendingTransferActionKeys();
	return {
		chooseDownloadDestination: chooseDownloadDirectoryDestination,
		chooseDownloadFileDestination,
		confirmDownload,
		confirmUpload,
		handleUploadDragLeave,
		handleUploadDragOver,
		handleUploadDrop,
		requestDownload,
		requestUpload,
		activityActions: {
			pendingActionKeys,
			onCancel: cancelTransfer,
			onCancelOperation: cancelOperation,
			onCopyPath: copyTransferLocalPath,
			onExportOperation: exportOperationReport,
			onOpen: openTransferLocalPath,
			onRetry: retryTransfer,
			onRetryOperation: retryOperation,
			onReveal: revealTransferLocalPath,
		},
	};
}
