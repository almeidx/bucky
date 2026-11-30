import type {
	cancelOperation,
	cancelTransfer,
	copyTransferLocalPath,
	exportOperationReport,
	openTransferLocalPath,
	retryOperation,
	retryTransfer,
	revealTransferLocalPath,
} from "./transferActivityActions.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface TransferActivityActions {
	readonly pendingActionKeys: ReadonlySet<string>;
	onCancel: typeof cancelTransfer;
	onCancelOperation: typeof cancelOperation;
	onCopyPath: typeof copyTransferLocalPath;
	onExportOperation: typeof exportOperationReport;
	onOpen: typeof openTransferLocalPath;
	onRetry: typeof retryTransfer;
	onRetryOperation: typeof retryOperation;
	onReveal: typeof revealTransferLocalPath;
}
