import { expect } from "vitest";
import type { S3Adapter } from "../main/s3/s3Adapter.js";
import type { ConnectionId } from "../shared/types.js";
import type { S3IntegrationScenario } from "./integrationS3ScenarioModel.js";
import { fetchPresignedJson } from "./integrationS3TestHarness.js";

export async function exerciseS3IntegrationReadFlow(input: {
  adapter: S3Adapter;
  connectionId: ConnectionId;
  bucket: string;
  customCaBundlePath?: string;
  scenario: S3IntegrationScenario;
}): Promise<void> {
  const { adapter, bucket, connectionId, customCaBundlePath, scenario } = input;
  const { key, pagedPrefix, prefix } = scenario;

  const validation = await adapter.testConnection(connectionId);
  expect(validation.ok).toBe(true);

  const buckets = await adapter.listBuckets(connectionId);
  expect(buckets).toContainEqual(
    expect.objectContaining({
      name: bucket,
      status: "unverified",
      manuallyPinned: false,
    }),
  );
  await expect(adapter.headBucket(connectionId, bucket)).resolves.toBeUndefined();

  const listed = await adapter.listPrefix({
    connectionId,
    bucket,
    prefix,
  });
  expect(listed.rows.some((row) => row.key === key)).toBe(true);

  const firstPage = await adapter.listPrefix({
    connectionId,
    bucket,
    prefix: pagedPrefix,
  });
  expect(firstPage.isTruncated).toBe(true);
  expect(firstPage.continuationToken).toBeDefined();
  expect(firstPage.rows).toHaveLength(1000);
  const secondPage = await adapter.listPrefix({
    connectionId,
    bucket,
    prefix: pagedPrefix,
    continuationToken: firstPage.continuationToken,
  });
  expect(secondPage.isTruncated).toBe(false);
  expect(secondPage.rows).toHaveLength(1);

  const head = await adapter.headObject(connectionId, bucket, key);
  expect(head.contentType).toContain("json");
  await expect(adapter.headObject(connectionId, bucket, `${prefix}missing.txt`)).rejects.toEqual(
    expect.objectContaining({
      category: "not-found",
      hint: expect.stringContaining("object-vs-prefix ambiguity"),
    }),
  );

  const jump = await adapter.directJump(connectionId, bucket, key);
  expect(jump.treatedAs).toBe("object");
  expect(jump.selectedKey).toBe(key);

  const presigned = await adapter.presign({
    connectionId,
    bucket,
    key,
    expiresInSeconds: 60,
  });
  const presignedResponse = await fetchPresignedJson(presigned.url, customCaBundlePath);
  expect(presignedResponse.status).toBe(200);
  expect(presignedResponse.body).toEqual({ ok: true });
}
