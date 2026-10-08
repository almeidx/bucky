import type { ConnectionId, OperationDetail, OperationId, OperationReport, TransferItem } from "../../shared/types.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import type { DownloadTransferContext, DownloadTransferHost } from "./operationQueueDownloadRunner.js";

export interface ByteProgress {
	done: number;
	total?: number;
}

export interface DownloadOperationHost {
	adapter: Pick<S3Adapter, "listObjectsRecursive">;
	operationSignal: (report: OperationReport) => AbortSignal;
	markReportRunning: (report: OperationReport) => void;
	updateReportSummary: (report: OperationReport, summary: string) => void;
	createTransfer: (
		operationId: OperationId,
		kind: "download",
		connectionId: ConnectionId,
		bucket: string,
		key: string,
	) => TransferItem;
	setDownloadContext: (id: TransferItem["id"], context: DownloadTransferContext) => void;
	getDownloadContext: (id: TransferItem["id"]) => DownloadTransferContext | undefined;
	runLimited: <T>(connectionId: ConnectionId, fn: () => Promise<T>) => Promise<T>;
	markTransferCanceled: (transfer: TransferItem, message: string) => void;
	addReportDetail: (report: OperationReport, detail: OperationDetail) => void;
	finishReport: (report: OperationReport, options?: { canceled?: boolean }) => void;
	failReport: (report: OperationReport, error: unknown) => void;
	transferByteProgress: (operationId: OperationId, kind: "download") => ByteProgress;
	transferDetailStatus: (transfer: TransferItem) => OperationDetail["status"];
	downloadTransferHost: () => DownloadTransferHost;
}
