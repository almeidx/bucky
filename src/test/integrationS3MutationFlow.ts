import type { OperationQueue } from "../main/operations/operationQueue.js";
import type { S3Adapter } from "../main/s3/s3Adapter.js";
import type { ConnectionId } from "../shared/types.js";
import type { S3IntegrationScenario } from "./integrationS3ScenarioModel.js";
import { exerciseS3IntegrationCopyFlow } from "./integrationS3CopyFlow.js";
import { exerciseS3IntegrationDeleteFlow } from "./integrationS3DeleteFlow.js";
import { exerciseS3IntegrationRenameFlow } from "./integrationS3RenameFlow.js";

export interface S3IntegrationMutationFlowInput {
  queue: OperationQueue;
  adapter: S3Adapter;
  connectionId: ConnectionId;
  bucket: string;
  multipartCopyThresholdBytes?: number;
  scenario: S3IntegrationScenario;
}

export async function exerciseS3IntegrationMutationFlow(
  input: S3IntegrationMutationFlowInput,
): Promise<void> {
  await exerciseS3IntegrationCopyFlow(input);
  await exerciseS3IntegrationRenameFlow(input);
  await exerciseS3IntegrationDeleteFlow(input);
}
