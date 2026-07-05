import { PutObjectCommand, type S3Client } from "@aws-sdk/client-s3";
import { chunk } from "./integrationS3TestHarness.js";
import type { S3IntegrationScenario } from "./integrationS3ScenarioModel.js";

export async function seedS3IntegrationObjects(
  seedClient: S3Client,
  bucket: string,
  scenario: S3IntegrationScenario,
  multipartCopyThresholdBytes?: number,
): Promise<void> {
  await seedClient.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: scenario.key,
      Body: JSON.stringify({ ok: true }),
      ContentType: "application/json",
    }),
  );
  await seedClient.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: scenario.resumeDownloadKey,
      Body: scenario.resumeDownloadBody,
      ContentType: "text/plain",
    }),
  );
  await seedClient.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: scenario.renameSourceKey,
      Body: "rename me",
      ContentType: "text/plain",
    }),
  );
  if (multipartCopyThresholdBytes !== undefined) {
    await seedClient.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: scenario.multipartRenameSourceKey,
        Body: Buffer.alloc(multipartCopyThresholdBytes + 1, "m"),
        ContentType: "text/plain",
      }),
    );
  }
  await seedClient.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: scenario.crossBucketSourceKey,
      Body: "move across buckets",
      ContentType: "text/plain",
    }),
  );
  await seedClient.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: scenario.copySourceKey,
      Body: "copy me",
      ContentType: "text/plain",
    }),
  );
  for (const objectKey of scenario.copyPrefixKeys) {
    await seedClient.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        Body: "copy prefix item",
        ContentType: "text/plain",
      }),
    );
  }
  await seedClient.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: scenario.crossBucketCopySourceKey,
      Body: "copy across buckets",
      ContentType: "text/plain",
    }),
  );
  await seedClient.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: scenario.deleteKey,
      Body: "delete me",
      ContentType: "text/plain",
    }),
  );
  for (const objectKey of scenario.deletePrefixKeys) {
    await seedClient.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        Body: "delete prefix item",
        ContentType: "text/plain",
      }),
    );
  }
  for (const batch of chunk(scenario.pagedKeys, 50)) {
    await Promise.all(
      batch.map((objectKey) =>
        seedClient.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: objectKey,
            Body: "paged item",
            ContentType: "text/plain",
          }),
        ),
      ),
    );
  }
}
