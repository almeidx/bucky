import type {
  ConnectionId,
  MetadataRewriteInput,
  OperationId,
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
  UploadRetryContext,
} from "./operationQueueUploadOperationTypes.js";
import type { UploadPlanItem } from "./operationQueueUploadDiscovery.js";

export type OperationRetryContext =
  | { kind: "upload"; input: UploadRequest; attemptedItems: UploadPlanItem[] }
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
  createReport(kind: OperationReport["kind"], summary: string): OperationReport;
  emit(): void;
  downloadOperationHost(): DownloadOperationHost;
  uploadOperationHost(): UploadOperationHost;
  startDelete(input: unknown): Promise<OperationReport>;
  startRename(connectionId: unknown, plan: unknown): Promise<OperationReport>;
  startTagEdit(input: unknown): Promise<OperationReport>;
  startMetadataRewrite(input: unknown): Promise<OperationReport>;
}
