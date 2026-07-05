import { expect } from "vitest";
import type { S3IntegrationMutationFlowInput } from "./integrationS3MutationFlow.js";
import { waitForReport } from "./integrationS3TestHarness.js";

export async function exerciseS3IntegrationDeleteFlow(
  input: S3IntegrationMutationFlowInput,
): Promise<void> {
  const { adapter, bucket, connectionId, queue, scenario } = input;

  const deleteReport = await queue.startDelete({
    connectionId,
    bucket,
    keys: [scenario.deleteKey],
    prefixes: [scenario.deletePrefix],
  });
  await waitForReport(queue, deleteReport.id);
  expect(queue.reports.find((report) => report.id === deleteReport.id)).toEqual(
    expect.objectContaining({
      status: "succeeded",
      succeeded: 3,
    }),
  );
  const deletedPrefixListing = await adapter.listPrefix({
    connectionId,
    bucket,
    prefix: scenario.deletePrefix,
  });
  expect(deletedPrefixListing.rows).toHaveLength(0);
}
