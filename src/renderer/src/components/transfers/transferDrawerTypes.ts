import type { OperationReport, TransferItem } from "../../../../shared/types.js";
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

// TRANSITIONAL(untangle): the drawer components take the transfer-activity
// actions as props until they import them; remove both action interfaces then.
export interface TransferDrawerTransferActions {
	readonly pendingActionKeys: ReadonlySet<string>;
	onCancel: typeof cancelTransfer;
	onCopyPath: typeof copyTransferLocalPath;
	onOpen: typeof openTransferLocalPath;
	onReveal: typeof revealTransferLocalPath;
	onRetry: typeof retryTransfer;
}

export interface TransferDrawerOperationActions {
	onExportOperation: typeof exportOperationReport;
	onCancelOperation: typeof cancelOperation;
	onRetryOperation: typeof retryOperation;
}

export interface TransferDrawerProps extends TransferDrawerTransferActions, TransferDrawerOperationActions {
	connectionDisplayNames: ReadonlyMap<TransferItem["connectionId"], string>;
	open: boolean;
	transfers: TransferItem[];
	reports: OperationReport[];
	onToggle: () => void;
}
