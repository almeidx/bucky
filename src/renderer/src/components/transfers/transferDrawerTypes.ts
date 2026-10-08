import type { OperationReport, TransferItem } from "../../../../shared/types.js";

export interface TransferDrawerTransferActions {
	readonly pendingActionKeys: ReadonlySet<string>;
	onCancel: (id: TransferItem["id"], failureLabel?: string) => Promise<void>;
	onCopyPath: (id: TransferItem["id"], path: string) => Promise<void>;
	onOpen: (id: TransferItem["id"], path: string) => Promise<void>;
	onReveal: (id: TransferItem["id"], path: string) => Promise<void>;
	onRetry: (id: TransferItem["id"], failureLabel?: string) => Promise<void>;
}

export interface TransferDrawerOperationActions {
	onExportOperation: (id: OperationReport["id"]) => Promise<OperationReportActionResult>;
	onCancelOperation: (id: OperationReport["id"]) => Promise<OperationReportActionResult>;
	onRetryOperation: (id: OperationReport["id"]) => Promise<OperationReportActionResult>;
}

export interface OperationReportActionResult {
	failure?: string;
}

export interface TransferDrawerProps extends TransferDrawerTransferActions, TransferDrawerOperationActions {
	connectionDisplayNames: ReadonlyMap<TransferItem["connectionId"], string>;
	open: boolean;
	transfers: TransferItem[];
	reports: OperationReport[];
	onToggle: () => void;
}
