import { DeleteBucketCommand, DeleteObjectsCommand, type S3Client } from "@aws-sdk/client-s3";
import { chunk } from "./integrationS3TestHarness.js";
import type { S3IntegrationScenario } from "./integrationS3ScenarioModel.js";

export async function cleanupS3IntegrationScenario(
  seedClient: S3Client,
  bucket: string,
  scenario: S3IntegrationScenario,
  crossBucketCreated: boolean,
): Promise<void> {
  for (const batch of chunk(scenario.cleanupKeys, 1000)) {
    await seedClient
      .send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: { Objects: batch.map((objectKey) => ({ Key: objectKey })) },
        }),
      )
      .catch(() => undefined);
  }
  if (!crossBucketCreated) {
    return;
  }
  for (const batch of chunk(scenario.crossBucketCleanupKeys, 1000)) {
    await seedClient
      .send(
        new DeleteObjectsCommand({
          Bucket: scenario.crossBucket,
          Delete: { Objects: batch.map((objectKey) => ({ Key: objectKey })) },
        }),
      )
      .catch(() => undefined);
  }
  await seedClient
    .send(new DeleteBucketCommand({ Bucket: scenario.crossBucket }))
    .catch(() => undefined);
}
