import type { OperationQueueChange } from "./operationQueueRuntime.js";
import type {
  ConnectionId,
  MetadataRewriteInput,
  OperationId,
  OperationDetail,
  OperationReport,
  RenamePlan,
  RenamePlanItem,
  TransferId,
  TransferItem,
  UploadRequest,
} from "../../shared/types.js";
import type { DownloadOperationHost } from "./operationQueueDownloadOperationTypes.js";
import type { DownloadTransferContext } from "./operationQueueDownloadRunner.js";
import type { DeleteInput, TagEditInput } from "./operationQueueMutationInputs.js";
import type {
  UploadOperationHost,
  UploadOperationRetryContext,
  UploadRetryContext,
} from "./operationQueueUploadOperationTypes.js";

export type OperationRetryContext =
  | ({ kind: "upload"; input: UploadRequest } & UploadOperationRetryContext)
  | { kind: "delete"; input: DeleteInput }
  | {
      kind: "rename";
      connectionId: ConnectionId;
      plan: RenamePlan;
      attemptedItems: RenamePlanItem[];
    }
  | { kind: "tag-edit"; input: TagEditInput }
  | { kind: "metadata-rewrite"; input: MetadataRewriteInput };

export interface OperationQueueRetryHost {
  transfers: TransferItem[];
  reports: OperationReport[];
  downloadContexts: Map<TransferId, DownloadTransferContext>;
  uploadContexts: Map<TransferId, UploadRetryContext>;
  operationContexts: Map<OperationId, OperationRetryContext>;
  uploadRetryContext?(
    id: OperationId,
    input: UploadRequest,
  ): Extract<OperationRetryContext, { kind: "upload" }>;
  failedReportDetails?(id: OperationId): AsyncIterable<OperationDetail>;
  createReport(kind: OperationReport["kind"], summary: string): OperationReport;
  emit(change?: OperationQueueChange): void;
  downloadOperationHost(): DownloadOperationHost;
  uploadOperationHost(): UploadOperationHost;
  startDelete(input: unknown): Promise<OperationReport>;
  startRename(connectionId: unknown, plan: unknown): Promise<OperationReport>;
  startTagEdit(input: unknown): Promise<OperationReport>;
  startMetadataRewrite(input: unknown): Promise<OperationReport>;
}
