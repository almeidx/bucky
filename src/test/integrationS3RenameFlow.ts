import { expect } from "vitest";
import type { S3IntegrationMutationFlowInput } from "./integrationS3MutationFlow.js";
import {
  exerciseOptionalMultipartRename,
  expectRetainedSourceReport,
  waitForReport,
} from "./integrationS3TestHarness.js";

export async function exerciseS3IntegrationRenameFlow(
  input: S3IntegrationMutationFlowInput,
): Promise<void> {
  const { adapter, bucket, connectionId, multipartCopyThresholdBytes, queue, scenario } = input;

  const renameReport = await queue.startRename(connectionId, {
    sourceBucket: bucket,
    destinationBucket: bucket,
    remoteConflictPolicy: "overwrite",
    items: [
      {
        sourceKey: scenario.renameSourceKey,
        destinationKey: scenario.renameDestinationKey,
        deleteOriginalAfterCopy: true,
      },
    ],
    requiresMultipartCopy: false,
    warning: "copy then delete",
  });
  await waitForReport(queue, renameReport.id);
  expectRetainedSourceReport(
    queue.reports.find((report) => report.id === renameReport.id),
    scenario.renameSourceKey,
    scenario.renameDestinationKey,
  );
  for (const key of [scenario.renameSourceKey, scenario.renameDestinationKey]) {
    await expect(adapter.headObject(connectionId, bucket, key)).resolves.toMatchObject({
      contentType: expect.stringContaining("text"),
      size: "rename me".length,
    });
  }
  const renamedListing = await adapter.listPrefix({
    connectionId,
    bucket,
    prefix: `${scenario.prefix}renamed/`,
  });
  expect(renamedListing.rows.some((row) => row.key === scenario.renameDestinationKey)).toBe(true);
  const rootListingAfterRename = await adapter.listPrefix({
    connectionId,
    bucket,
    prefix: scenario.prefix,
  });
  expect(rootListingAfterRename.rows.some((row) => row.key === scenario.renameSourceKey)).toBe(
    true,
  );

  await exerciseOptionalMultipartRename({
    thresholdBytes: multipartCopyThresholdBytes,
    queue,
    adapter,
    connectionId,
    bucket,
    prefix: scenario.prefix,
    sourceKey: scenario.multipartRenameSourceKey,
    destinationKey: scenario.multipartRenameDestinationKey,
  });

  const crossBucketRenameReport = await queue.startRename(connectionId, {
    sourceBucket: bucket,
    destinationBucket: scenario.crossBucket,
    remoteConflictPolicy: "overwrite",
    items: [
      {
        sourceKey: scenario.crossBucketSourceKey,
        destinationKey: scenario.crossBucketDestinationKey,
        deleteOriginalAfterCopy: true,
      },
    ],
    requiresMultipartCopy: false,
    warning: "copy then delete",
  });
  await waitForReport(queue, crossBucketRenameReport.id);
  expectRetainedSourceReport(
    queue.reports.find((report) => report.id === crossBucketRenameReport.id),
    scenario.crossBucketSourceKey,
    scenario.crossBucketDestinationKey,
  );
  const crossBucketListing = await adapter.listPrefix({
    connectionId,
    bucket: scenario.crossBucket,
    prefix: scenario.prefix,
  });
  expect(
    crossBucketListing.rows.some((row) => row.key === scenario.crossBucketDestinationKey),
  ).toBe(true);
  const crossBucketHead = await adapter.headObject(
    connectionId,
    scenario.crossBucket,
    scenario.crossBucketDestinationKey,
  );
  expect(crossBucketHead.contentType).toContain("text");
  expect(crossBucketHead.size).toBe("move across buckets".length);
  await expect(
    adapter.headObject(connectionId, bucket, scenario.crossBucketSourceKey),
  ).resolves.toMatchObject({ size: "move across buckets".length });
  const sourceListingAfterCrossBucketRename = await adapter.listPrefix({
    connectionId,
    bucket,
    prefix: scenario.prefix,
  });
  expect(
    sourceListingAfterCrossBucketRename.rows.some(
      (row) => row.key === scenario.crossBucketSourceKey,
    ),
  ).toBe(true);
}
