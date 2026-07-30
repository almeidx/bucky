import { S3Client } from "@aws-sdk/client-s3";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { readFile } from "node:fs/promises";
import { Agent as HttpsAgent } from "node:https";
import { ConfigStore } from "../main/config/configStore.js";
import { Logger } from "../main/logging/logger.js";
import { OperationQueue } from "../main/operations/operationQueue.js";
import { S3Adapter } from "../main/s3/s3Adapter.js";
import { SecretStore } from "../main/security/secretStore.js";
import type { ConnectionId } from "../shared/types.js";
import {
  createIntegrationPaths,
  optionalBoundedPositiveIntegerEnv,
} from "./integrationS3TestHarness.js";

export interface S3IntegrationEnvironment {
  accessKeyId: string;
  bucket: string;
  customCaBundlePath?: string;
  endpoint: string;
  multipartCopyThresholdBytes?: number;
  region: string;
  secretAccessKey: string;
}

export interface BuckyS3IntegrationRuntime {
  adapter: S3Adapter;
  connectionId: ConnectionId;
  logger: Logger;
  queue: OperationQueue;
}

export function readS3IntegrationEnvironment(): S3IntegrationEnvironment {
  return {
    endpoint: process.env.BUCKY_TEST_S3_ENDPOINT!,
    accessKeyId: process.env.BUCKY_TEST_S3_ACCESS_KEY!,
    secretAccessKey: process.env.BUCKY_TEST_S3_SECRET_KEY!,
    region: process.env.BUCKY_TEST_S3_REGION ?? "us-east-1",
    bucket: process.env.BUCKY_TEST_S3_BUCKET!,
    customCaBundlePath: process.env.BUCKY_TEST_S3_CUSTOM_CA_BUNDLE,
    multipartCopyThresholdBytes: optionalBoundedPositiveIntegerEnv(
      "BUCKY_TEST_S3_MULTIPART_COPY_THRESHOLD_BYTES",
      1024 * 1024,
    ),
  };
}

export async function createS3IntegrationSeedClient({
  accessKeyId,
  customCaBundlePath,
  endpoint,
  region,
  secretAccessKey,
}: S3IntegrationEnvironment): Promise<S3Client> {
  return new S3Client({
    endpoint,
    region,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
    ...(customCaBundlePath
      ? {
          requestHandler: new NodeHttpHandler({
            httpsAgent: new HttpsAgent({
              keepAlive: true,
              ca: await readFile(customCaBundlePath),
            }),
          }),
        }
      : {}),
  });
}

export async function createBuckyS3IntegrationRuntime(
  root: string,
  {
    accessKeyId,
    bucket,
    customCaBundlePath,
    endpoint,
    multipartCopyThresholdBytes,
    region,
    secretAccessKey,
  }: S3IntegrationEnvironment,
): Promise<BuckyS3IntegrationRuntime> {
  const paths = await createIntegrationPaths(root);
  const configStore = new ConfigStore(paths);
  await configStore.load();
  const connection = await configStore.upsertConnection({
    displayName: "Local MinIO",
    provider: "minio",
    endpoint,
    region,
    addressing: "path",
    ...(customCaBundlePath ? { customCaBundlePath } : {}),
    skipTlsVerify: false,
    acceptedHttpWarning: true,
    acceptedTlsWarning: false,
    pinnedBuckets: [bucket],
    secret: { accessKeyId, secretAccessKey },
  });
  await configStore.patchConnection({
    ...connection,
    secretStorage: "plaintext",
    plaintextSecret: {
      accessKeyId,
      secretAccessKey,
      disclosureAcceptedAt: new Date().toISOString(),
    },
  });
  const secretStore = new SecretStore(configStore);
  const logger = new Logger(paths);
  const adapter = new S3Adapter(
    configStore,
    secretStore,
    logger,
    multipartCopyThresholdBytes === undefined ? undefined : { multipartCopyThresholdBytes },
  );
  const queue = new OperationQueue(adapter, logger);

  return {
    adapter,
    connectionId: connection.id,
    logger,
    queue,
  };
}
