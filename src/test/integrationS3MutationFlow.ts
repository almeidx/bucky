import { expect } from "vitest";
import type { OperationQueue } from "../main/operations/operationQueue.js";
import { waitForReport } from "../main/operations/operationQueueTestUtils.js";
import type { S3Adapter } from "../main/s3/s3Adapter.js";
import type { ConnectionId, OperationReport } from "../shared/types.js";
import type { S3IntegrationScenario } from "./integrationS3Scenario.js";

interface S3IntegrationMutationFlowInput {
	queue: OperationQueue;
	adapter: S3Adapter;
	connectionId: ConnectionId;
	bucket: string;
	multipartCopyThresholdBytes?: number;
	scenario: S3IntegrationScenario;
}

export async function exerciseS3IntegrationMutationFlow(input: S3IntegrationMutationFlowInput): Promise<void> {
	await exerciseS3IntegrationCopyFlow(input);
	await exerciseS3IntegrationRenameFlow(input);
	await exerciseS3IntegrationDeleteFlow(input);
}

async function exerciseS3IntegrationCopyFlow(input: S3IntegrationMutationFlowInput): Promise<void> {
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
	await expect(adapter.headObject(connectionId, bucket, scenario.copySourceKey)).resolves.toMatchObject({
		contentType: expect.stringContaining("text"),
		key: scenario.copySourceKey,
		size: "copy me".length,
	});
	await expect(adapter.headObject(connectionId, bucket, scenario.copyDestinationKey)).resolves.toMatchObject({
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
	await expect(adapter.headObject(connectionId, bucket, scenario.crossBucketCopySourceKey)).resolves.toMatchObject({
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

async function exerciseS3IntegrationRenameFlow(input: S3IntegrationMutationFlowInput): Promise<void> {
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
	expect(rootListingAfterRename.rows.some((row) => row.key === scenario.renameSourceKey)).toBe(true);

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
	expect(crossBucketListing.rows.some((row) => row.key === scenario.crossBucketDestinationKey)).toBe(true);
	const crossBucketHead = await adapter.headObject(
		connectionId,
		scenario.crossBucket,
		scenario.crossBucketDestinationKey,
	);
	expect(crossBucketHead.contentType).toContain("text");
	expect(crossBucketHead.size).toBe("move across buckets".length);
	await expect(adapter.headObject(connectionId, bucket, scenario.crossBucketSourceKey)).resolves.toMatchObject({
		size: "move across buckets".length,
	});
	const sourceListingAfterCrossBucketRename = await adapter.listPrefix({
		connectionId,
		bucket,
		prefix: scenario.prefix,
	});
	expect(sourceListingAfterCrossBucketRename.rows.some((row) => row.key === scenario.crossBucketSourceKey)).toBe(true);
}

async function exerciseOptionalMultipartRename(input: {
	thresholdBytes?: number;
	queue: OperationQueue;
	adapter: S3Adapter;
	connectionId: ConnectionId;
	bucket: string;
	prefix: string;
	sourceKey: string;
	destinationKey: string;
}): Promise<void> {
	if (input.thresholdBytes === undefined) {
		return;
	}
	const multipartRenameReport = await input.queue.startRename(input.connectionId, {
		sourceBucket: input.bucket,
		destinationBucket: input.bucket,
		remoteConflictPolicy: "overwrite",
		items: [
			{
				sourceKey: input.sourceKey,
				destinationKey: input.destinationKey,
				size: input.thresholdBytes + 1,
				deleteOriginalAfterCopy: true,
			},
		],
		requiresMultipartCopy: true,
		warning: "copy then delete",
	});
	await waitForReport(input.queue, multipartRenameReport.id);
	expectRetainedSourceReport(
		input.queue.reports.find((report) => report.id === multipartRenameReport.id),
		input.sourceKey,
		input.destinationKey,
	);
	const multipartRenamed = await input.adapter.headObject(input.connectionId, input.bucket, input.destinationKey);
	expect(multipartRenamed.size).toBe(input.thresholdBytes + 1);
	await expect(input.adapter.headObject(input.connectionId, input.bucket, input.sourceKey)).resolves.toMatchObject({
		size: input.thresholdBytes + 1,
	});
	const rootListingAfterMultipartRename = await input.adapter.listPrefix({
		connectionId: input.connectionId,
		bucket: input.bucket,
		prefix: input.prefix,
	});
	expect(rootListingAfterMultipartRename.rows.some((row) => row.key === input.sourceKey)).toBe(true);
}

function expectRetainedSourceReport(
	report: OperationReport | undefined,
	sourceKey: string,
	destinationKey: string,
): void {
	// The integration runtime uses the MinIO provider, whose conditional source
	// deletion is unverified. A move must copy the destination and retain the source.
	expect(report).toMatchObject({
		kind: "rename",
		status: "failed",
		succeeded: 0,
		failed: 1,
		details: [
			{
				key: sourceKey,
				targetKey: destinationKey,
				status: "failed",
				message: expect.stringContaining("Copied destination, but original delete failed:"),
				error: {
					message: "This provider does not have verified conditional delete support; original was retained.",
				},
			},
		],
	});
}

async function exerciseS3IntegrationDeleteFlow(input: S3IntegrationMutationFlowInput): Promise<void> {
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
