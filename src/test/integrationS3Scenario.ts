import { DeleteBucketCommand, DeleteObjectsCommand, PutObjectCommand, type S3Client } from "@aws-sdk/client-s3";

export interface S3IntegrationScenario {
	prefix: string;
	key: string;
	resumeDownloadKey: string;
	resumeDownloadBody: string;
	resumeDownloadPrefix: string;
	renameSourceKey: string;
	renameDestinationKey: string;
	multipartRenameSourceKey: string;
	multipartRenameDestinationKey: string;
	crossBucket: string;
	crossBucketSourceKey: string;
	crossBucketDestinationKey: string;
	copySourceKey: string;
	copyDestinationKey: string;
	copyPrefix: string;
	copyPrefixKeys: string[];
	copyPrefixDestination: string;
	copyPrefixDestinationKeys: string[];
	uploadPrefix: string;
	uploadFileKey: string;
	uploadNestedKey: string;
	crossBucketCopySourceKey: string;
	crossBucketCopyDestinationKey: string;
	deleteKey: string;
	deletePrefix: string;
	deletePrefixKeys: string[];
	pagedPrefix: string;
	pagedKeys: string[];
	cleanupKeys: string[];
	crossBucketCleanupKeys: string[];
}

export function createS3IntegrationScenario(): S3IntegrationScenario {
	const prefix = `bucky-it-${Date.now()}/`;
	const key = `${prefix}manifest.json`;
	const resumeDownloadKey = `${prefix}range-resume.txt`;
	const resumeDownloadBody = "range resume from minio";
	const resumeDownloadPrefix = "range ";
	const renameSourceKey = `${prefix}rename-source.txt`;
	const renameDestinationKey = `${prefix}renamed/rename-destination.txt`;
	const multipartRenameSourceKey = `${prefix}multipart-source.txt`;
	const multipartRenameDestinationKey = `${prefix}multipart/multipart-destination.txt`;
	const crossBucket = `bucky-it-dest-${Date.now()}`;
	const crossBucketSourceKey = `${prefix}cross-bucket-source.txt`;
	const crossBucketDestinationKey = `${prefix}cross-bucket-destination.txt`;
	const copySourceKey = `${prefix}copy-source.txt`;
	const copyDestinationKey = `${prefix}copied/copy-destination.txt`;
	const copyPrefix = `${prefix}copy-prefix/`;
	const copyPrefixKeys = [`${copyPrefix}a.txt`, `${copyPrefix}nested/b.txt`];
	const copyPrefixDestination = `${prefix}copy-prefix-dest/`;
	const copyPrefixDestinationKeys = copyPrefixKeys.map(
		(objectKey) => `${copyPrefixDestination}${objectKey.slice(copyPrefix.length)}`,
	);
	const uploadPrefix = `${prefix}uploaded/`;
	const uploadFileKey = `${uploadPrefix}local.txt`;
	const uploadNestedKey = `${uploadPrefix}local-dir/nested/data.csv`;
	const crossBucketCopySourceKey = `${prefix}cross-bucket-copy-source.txt`;
	const crossBucketCopyDestinationKey = `${prefix}cross-bucket-copy-destination.txt`;
	const deleteKey = `${prefix}delete-me.txt`;
	const deletePrefix = `${prefix}delete-prefix/`;
	const deletePrefixKeys = [`${deletePrefix}a.txt`, `${deletePrefix}b.txt`];
	const pagedPrefix = `${prefix}paged/`;
	const pagedKeys = Array.from(
		{ length: 1001 },
		(_, index) => `${pagedPrefix}${index.toString().padStart(4, "0")}.txt`,
	);
	const cleanupKeys = [
		key,
		resumeDownloadKey,
		renameSourceKey,
		renameDestinationKey,
		multipartRenameSourceKey,
		multipartRenameDestinationKey,
		crossBucketSourceKey,
		copySourceKey,
		copyDestinationKey,
		...copyPrefixKeys,
		...copyPrefixDestinationKeys,
		uploadFileKey,
		uploadNestedKey,
		crossBucketCopySourceKey,
		deleteKey,
		...deletePrefixKeys,
		...pagedKeys,
	];
	const crossBucketCleanupKeys = [crossBucketDestinationKey, crossBucketCopyDestinationKey];
	return {
		prefix,
		key,
		resumeDownloadKey,
		resumeDownloadBody,
		resumeDownloadPrefix,
		renameSourceKey,
		renameDestinationKey,
		multipartRenameSourceKey,
		multipartRenameDestinationKey,
		crossBucket,
		crossBucketSourceKey,
		crossBucketDestinationKey,
		copySourceKey,
		copyDestinationKey,
		copyPrefix,
		copyPrefixKeys,
		copyPrefixDestination,
		copyPrefixDestinationKeys,
		uploadPrefix,
		uploadFileKey,
		uploadNestedKey,
		crossBucketCopySourceKey,
		crossBucketCopyDestinationKey,
		deleteKey,
		deletePrefix,
		deletePrefixKeys,
		pagedPrefix,
		pagedKeys,
		cleanupKeys,
		crossBucketCleanupKeys,
	};
}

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
	await seedClient.send(new DeleteBucketCommand({ Bucket: scenario.crossBucket })).catch(() => undefined);
}

function chunk<T>(items: T[], size: number): T[][] {
	const batches: T[][] = [];
	for (let index = 0; index < items.length; index += size) {
		batches.push(items.slice(index, index + size));
	}
	return batches;
}
