import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { Agent as HttpsAgent, get as httpsGet } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import {
	CreateBucketCommand,
	DeleteBucketCommand,
	DeleteObjectsCommand,
	PutObjectCommand,
	S3Client,
} from "@aws-sdk/client-s3";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { describe, expect, it } from "vitest";
import { openConfigStore } from "../main/config/configStoreTestHarness.js";
import { Logger } from "../main/logging/logger.js";
import type { OperationQueue } from "../main/operations/operationQueue.js";
import { makeQueue, waitForReport } from "../main/operations/operationQueueTestUtils.js";
import { S3Adapter } from "../main/s3/s3Adapter.js";
import { SecretStore } from "../main/security/secretStore.js";
import type { OwnedPartialFile } from "../main/storage/ownedPartialFile.js";
import type { ConnectionId, OperationReport } from "../shared/types.js";
import { createIntegrationPaths, reportIntegrationSkip, required } from "./integrationS3TestHarness.js";

describe.skipIf(reportIntegrationSkip("Silo/S3 integration", required))("Silo/S3 integration", () => {
	it("exercises read, download, write, and destructive flows through Bucky", async () => {
		const environment = readS3IntegrationEnvironment();
		const { bucket, customCaBundlePath, multipartCopyThresholdBytes } = environment;
		const scenario = createS3IntegrationScenario();
		const { key, crossBucket, uploadPrefix, uploadFileKey, uploadNestedKey } = scenario;
		const seedClient = await createS3IntegrationSeedClient(environment);
		let root: string | undefined;
		let crossBucketCreated = false;

		try {
			await seedClient.send(new CreateBucketCommand({ Bucket: crossBucket }));
			crossBucketCreated = true;
			await seedS3IntegrationObjects(seedClient, bucket, scenario, multipartCopyThresholdBytes);

			root = await mkdtemp(join(tmpdir(), "bucky-s3-"));
			const downloadRoot = join(root, "downloads");
			await mkdir(downloadRoot, { recursive: true });
			const { adapter, connectionId, logger, queue } = await createBuckyS3IntegrationRuntime(root, environment);

			await exerciseS3IntegrationReadFlow({
				adapter,
				connectionId,
				bucket,
				customCaBundlePath,
				scenario,
			});

			const downloadReport = await queue.startDownload({
				connectionId,
				bucket,
				keys: [key],
				prefixes: [],
				destination: downloadRoot,
				conflictPolicy: "overwrite",
			});
			await waitForReport(queue, downloadReport.id);
			expect(queue.reports.find((report) => report.id === downloadReport.id)?.status).toBe("succeeded");
			await expect(readFile(join(downloadRoot, "manifest.json"), "utf8")).resolves.toBe(JSON.stringify({ ok: true }));

			const uploadRoot = join(root, "uploads-source");
			const uploadFilePath = join(uploadRoot, "local.txt");
			const uploadDirectoryPath = join(uploadRoot, "local-dir");
			await mkdir(join(uploadDirectoryPath, "nested"), { recursive: true });
			await writeFile(uploadFilePath, "local upload");
			await writeFile(join(uploadDirectoryPath, "nested", "data.csv"), "id,value\n1,ok\n");
			const uploadReport = await queue.startUpload({
				connectionId,
				bucket,
				prefix: uploadPrefix,
				paths: [uploadFilePath, uploadDirectoryPath],
				conflictPolicy: "overwrite",
			});
			await waitForReport(queue, uploadReport.id);
			expect(queue.reports.find((report) => report.id === uploadReport.id)?.status).toBe("succeeded");
			const uploadedPrefix = await adapter.listPrefix({
				connectionId,
				bucket,
				prefix: uploadPrefix,
			});
			expect(uploadedPrefix.rows.map((row) => row.key).sort()).toEqual([`${uploadPrefix}local-dir/`, uploadFileKey]);
			const uploadedNestedPrefix = await adapter.listPrefix({
				connectionId,
				bucket,
				prefix: `${uploadPrefix}local-dir/nested/`,
			});
			expect(uploadedNestedPrefix.rows.map((row) => row.key)).toEqual([uploadNestedKey]);

			await exerciseS3IntegrationResumeFlow({
				adapter,
				connectionId,
				bucket,
				downloadRoot,
				logger,
				scenario,
			});

			await adapter.putTags(connectionId, bucket, key, {
				env: "integration",
				team: "bucky",
			});
			await expect(adapter.getTags(connectionId, bucket, key)).resolves.toMatchObject({
				env: "integration",
				team: "bucky",
			});
			await adapter.putTags(connectionId, bucket, key, {});
			await expect(adapter.getTags(connectionId, bucket, key)).resolves.toEqual({});

			await adapter.rewriteMetadata({
				connectionId,
				bucket,
				key,
				contentType: "application/vnd.bucky.integration+json",
				userMetadata: { integration: "true" },
			});
			const rewritten = await adapter.headObject(connectionId, bucket, key);
			expect(rewritten.contentType).toBe("application/vnd.bucky.integration+json");
			expect(rewritten.metadata.integration).toBe("true");

			await exerciseS3IntegrationMutationFlow({
				queue,
				adapter,
				connectionId,
				bucket,
				multipartCopyThresholdBytes,
				scenario,
			});
		} finally {
			await cleanupS3IntegrationScenario(seedClient, bucket, scenario, crossBucketCreated);
			if (root) {
				await rm(root, { recursive: true, force: true });
			}
		}
	});
});

interface S3IntegrationEnvironment {
	accessKeyId: string;
	bucket: string;
	customCaBundlePath?: string;
	endpoint: string;
	multipartCopyThresholdBytes?: number;
	region: string;
	secretAccessKey: string;
}

interface BuckyS3IntegrationRuntime {
	adapter: S3Adapter;
	connectionId: ConnectionId;
	logger: Logger;
	queue: OperationQueue;
}

function readS3IntegrationEnvironment(): S3IntegrationEnvironment {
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

async function createS3IntegrationSeedClient({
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

async function createBuckyS3IntegrationRuntime(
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
	const configStore = openConfigStore(paths);
	await configStore.load();
	const connection = await configStore.upsertConnection({
		displayName: "Local Silo",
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
	const queue = makeQueue(adapter, { logger });

	return {
		adapter,
		connectionId: connection.id,
		logger,
		queue,
	};
}

function optionalBoundedPositiveIntegerEnv(name: string, max: number): number | undefined {
	const raw = process.env[name];
	if (!raw) {
		return undefined;
	}
	const parsed = Number(raw);
	if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
		throw new Error(`${name} must be an integer between 1 and ${max}.`);
	}
	return parsed;
}

async function exerciseS3IntegrationReadFlow(input: {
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

async function fetchPresignedJson(
	url: string,
	customCaBundlePath?: string,
): Promise<{ status: number; body: unknown }> {
	if (!customCaBundlePath) {
		const response = await fetch(url);
		return { status: response.status, body: await response.json() };
	}
	const ca = await readFile(customCaBundlePath);
	return new Promise((resolve, reject) => {
		const request = httpsGet(url, { agent: new HttpsAgent({ keepAlive: true, ca }) }, (response) => {
			const chunks: Buffer[] = [];
			response.on("data", (chunk: Buffer | string) => {
				chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
			});
			response.on("end", () => {
				try {
					resolve({
						status: response.statusCode ?? 0,
						body: JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown,
					});
				} catch (error) {
					reject(error);
				}
			});
		});
		request.on("error", reject);
		request.end();
	});
}

async function exerciseS3IntegrationResumeFlow(input: {
	adapter: S3Adapter;
	logger: Logger;
	connectionId: ConnectionId;
	bucket: string;
	downloadRoot: string;
	scenario: S3IntegrationScenario;
}): Promise<void> {
	const { adapter, bucket, connectionId, downloadRoot, logger, scenario } = input;
	const { resumeDownloadBody, resumeDownloadKey, resumeDownloadPrefix } = scenario;
	const observedDownloadRanges: Array<string | undefined> = [];
	const observedDownloadIfMatches: Array<string | undefined> = [];
	let injectedDownloadFailure = false;
	const resumeAdapter = {
		bundle: async (...args: Parameters<S3Adapter["bundle"]>) => {
			const bundle = await adapter.bundle(...args);
			return {
				...bundle,
				client: {
					send: async (
						command: {
							constructor: { name: string };
							input?: { IfMatch?: string; Key?: string; Range?: string };
						},
						options?: unknown,
					) => {
						if (command.constructor.name === "GetObjectCommand" && command.input?.Key === resumeDownloadKey) {
							observedDownloadRanges.push(command.input.Range);
							observedDownloadIfMatches.push(command.input.IfMatch);
							if (!injectedDownloadFailure) {
								injectedDownloadFailure = true;
								return { Body: failingReadableAfter(resumeDownloadPrefix) };
							}
						}
						return bundle.client.send(
							command as Parameters<S3Client["send"]>[0],
							options as Parameters<S3Client["send"]>[1],
						);
					},
				} as unknown as S3Client,
			};
		},
	} as S3Adapter;
	let ownedPart: OwnedPartialFile | undefined;
	const resumeQueue = makeQueue(resumeAdapter, {
		logger,
		partialRegistry: {
			register: async (file) => {
				ownedPart = file;
			},
			unregister: async () => undefined,
		},
	});
	const failedResumeReport = await resumeQueue.startDownload({
		connectionId,
		bucket,
		keys: [resumeDownloadKey],
		prefixes: [],
		destination: downloadRoot,
		conflictPolicy: "overwrite",
	});
	await waitForReport(resumeQueue, failedResumeReport.id);
	const failedResumeTransfer = resumeQueue.transfers[0]!;
	expect(failedResumeTransfer.status).toBe("failed");
	const resumeFinalPath = join(downloadRoot, "range-resume.txt");
	const resumePartPath = ownedPart!.path;
	const failedPart = await readFile(resumePartPath, "utf8");
	expect(["", resumeDownloadPrefix]).toContain(failedPart);
	if (failedPart !== resumeDownloadPrefix) {
		await writeFile(resumePartPath, resumeDownloadPrefix);
	}

	const resumedReport = await resumeQueue.retryTransfer(failedResumeTransfer.id);
	await waitForReport(resumeQueue, resumedReport.id);
	expect(resumeQueue.reports.find((report) => report.id === resumedReport.id)).toEqual(
		expect.objectContaining({
			status: "succeeded",
			succeeded: 1,
			failed: 0,
		}),
	);
	expect(resumeQueue.transfers[0]).toEqual(
		expect.objectContaining({
			attempts: 2,
			bytesDone: resumeDownloadBody.length,
			status: "succeeded",
		}),
	);
	await expect(readFile(resumeFinalPath, "utf8")).resolves.toBe(resumeDownloadBody);
	await expect(readFile(resumePartPath, "utf8")).rejects.toThrow("ENOENT");
	expect(observedDownloadRanges).toEqual([undefined, `bytes=${resumeDownloadPrefix.length}-`]);
	expect(observedDownloadIfMatches[1]).toMatch(/^"[a-f0-9]{32}"$/iu);
}

function failingReadableAfter(value: string): Readable {
	let step = 0;
	return new Readable({
		read() {
			if (step === 0) {
				step = 1;
				this.push(Buffer.from(value));
				return;
			}
			if (step === 1) {
				step = 2;
				this.destroy(new Error("Injected integration download failure."));
			}
		},
	});
}

interface S3IntegrationScenario {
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

function createS3IntegrationScenario(): S3IntegrationScenario {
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

async function seedS3IntegrationObjects(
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

async function cleanupS3IntegrationScenario(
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

interface S3IntegrationMutationFlowInput {
	queue: OperationQueue;
	adapter: S3Adapter;
	connectionId: ConnectionId;
	bucket: string;
	multipartCopyThresholdBytes?: number;
	scenario: S3IntegrationScenario;
}

async function exerciseS3IntegrationMutationFlow(input: S3IntegrationMutationFlowInput): Promise<void> {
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
