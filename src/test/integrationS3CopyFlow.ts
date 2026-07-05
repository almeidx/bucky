import { expect } from "vitest";
import type { S3IntegrationMutationFlowInput } from "./integrationS3MutationFlow.js";
import { waitForReport } from "./integrationS3TestHarness.js";

export async function exerciseS3IntegrationCopyFlow(
  input: S3IntegrationMutationFlowInput,
): Promise<void> {
  const { adapter, bucket, connectionId, queue, scenario } = input;

  const copyReport = await queue.startRename(connectionId, {
    operation: "copy",
    sourceBucket: bucket,
    destinationBucket: bucket,
    remoteConflictPolicy: "overwrite",
    items: [
      {
        sourceKey: scenario.copySourceKey,
        destinationKey: scenario.copyDestinationKey,
        deleteOriginalAfterCopy: false,
      },
    ],
    requiresMultipartCopy: false,
    warning: "copy without delete",
  });
  await waitForReport(queue, copyReport.id);
  expect(queue.reports.find((report) => report.id === copyReport.id)).toEqual(
    expect.objectContaining({
      kind: "copy",
      status: "succeeded",
      succeeded: 1,
      failed: 0,
    }),
  );
  await expect(
    adapter.headObject(connectionId, bucket, scenario.copySourceKey),
  ).resolves.toMatchObject({
    contentType: expect.stringContaining("text"),
    key: scenario.copySourceKey,
    size: "copy me".length,
  });
  await expect(
    adapter.headObject(connectionId, bucket, scenario.copyDestinationKey),
  ).resolves.toMatchObject({
    contentType: expect.stringContaining("text"),
    key: scenario.copyDestinationKey,
    size: "copy me".length,
  });

  const prefixCopyReport = await queue.startRename(connectionId, {
    operation: "copy",
    sourceBucket: bucket,
    destinationBucket: bucket,
    remoteConflictPolicy: "overwrite",
    items: [],
    prefixItems: [
      {
        sourcePrefix: scenario.copyPrefix,
        destinationPrefix: scenario.copyPrefixDestination,
      },
    ],
    requiresMultipartCopy: false,
    warning: "copy without delete",
  });
  await waitForReport(queue, prefixCopyReport.id);
  expect(queue.reports.find((report) => report.id === prefixCopyReport.id)).toEqual(
    expect.objectContaining({
      kind: "copy",
      status: "succeeded",
      succeeded: scenario.copyPrefixKeys.length,
      failed: 0,
    }),
  );
  for (const objectKey of scenario.copyPrefixKeys) {
    await expect(adapter.headObject(connectionId, bucket, objectKey)).resolves.toMatchObject({
      key: objectKey,
      size: "copy prefix item".length,
    });
  }
  for (const objectKey of scenario.copyPrefixDestinationKeys) {
    await expect(adapter.headObject(connectionId, bucket, objectKey)).resolves.toMatchObject({
      key: objectKey,
      size: "copy prefix item".length,
    });
  }

  const crossBucketCopyReport = await queue.startRename(connectionId, {
    operation: "copy",
    sourceBucket: bucket,
    destinationBucket: scenario.crossBucket,
    remoteConflictPolicy: "overwrite",
    items: [
      {
        sourceKey: scenario.crossBucketCopySourceKey,
        destinationKey: scenario.crossBucketCopyDestinationKey,
        deleteOriginalAfterCopy: false,
      },
    ],
    requiresMultipartCopy: false,
    warning: "copy without delete",
  });
  await waitForReport(queue, crossBucketCopyReport.id);
  expect(queue.reports.find((report) => report.id === crossBucketCopyReport.id)).toEqual(
    expect.objectContaining({
      kind: "copy",
      status: "succeeded",
      succeeded: 1,
      failed: 0,
    }),
  );
  await expect(
    adapter.headObject(connectionId, bucket, scenario.crossBucketCopySourceKey),
  ).resolves.toMatchObject({
    key: scenario.crossBucketCopySourceKey,
    size: "copy across buckets".length,
  });
  await expect(
    adapter.headObject(connectionId, scenario.crossBucket, scenario.crossBucketCopyDestinationKey),
  ).resolves.toMatchObject({
    key: scenario.crossBucketCopyDestinationKey,
    size: "copy across buckets".length,
  });
}
