import type {
	ConnectionId,
	OperationDetail,
	OperationId,
	OperationReport,
	TransferItem,
	UploadRequest,
} from "../../shared/types.js";
import type { UploadPlanItem } from "./operationQueueUploadDiscovery.js";
import type { UploadTransferHost } from "./operationQueueUploadRunner.js";

export interface UploadRetryContext {
	request: UploadRequest;
	item: UploadPlanItem;
}

export interface UploadOperationRetryContext {
	attemptedItems: UploadPlanItem[];
	rememberFailedItem?: (item: UploadPlanItem) => void;
	failedItems?: () => AsyncIterable<UploadPlanItem>;
}

export interface ByteProgress {
	done: number;
	total?: number;
}

export interface UploadOperationHost {
	operationSignal: (report: OperationReport) => AbortSignal;
	markReportRunning: (report: OperationReport) => void;
	updateReportSummary: (report: OperationReport, summary: string) => void;
	createTransfer: (
		operationId: OperationId,
		kind: "upload",
		connectionId: ConnectionId,
		bucket: string,
		key: string,
	) => TransferItem;
	setUploadContext: (id: TransferItem["id"], context: UploadRetryContext) => void;
	runLimited: <T>(connectionId: ConnectionId, fn: () => Promise<T>) => Promise<T>;
	markTransferCanceled: (transfer: TransferItem, message: string) => void;
	addReportDetail: (report: OperationReport, detail: OperationDetail) => void;
	finishReport: (report: OperationReport, options?: { canceled?: boolean }) => void;
	failReport: (report: OperationReport, error: unknown) => void;
	transferByteProgress: (operationId: OperationId, kind: "upload") => ByteProgress;
	transferDetailStatus: (transfer: TransferItem) => OperationDetail["status"];
	uploadTransferHost: () => UploadTransferHost;
}
