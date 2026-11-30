import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { Agent as HttpsAgent, get as httpsGet } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { CreateBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { describe, expect, it } from "vitest";
import { openConfigStore } from "../main/config/configStoreTestHarness.js";
import { Logger } from "../main/logging/logger.js";
import type { OperationQueue } from "../main/operations/operationQueue.js";
import { makeQueue, waitForReport } from "../main/operations/operationQueueTestUtils.js";
import { S3Adapter } from "../main/s3/s3Adapter.js";
import { SecretStore } from "../main/security/secretStore.js";
import type { OwnedPartialFile } from "../main/storage/ownedPartialFile.js";
import type { ConnectionId } from "../shared/types.js";
import { exerciseS3IntegrationMutationFlow } from "./integrationS3MutationFlow.js";
import {
	cleanupS3IntegrationScenario,
	createS3IntegrationScenario,
	seedS3IntegrationObjects,
	type S3IntegrationScenario,
} from "./integrationS3Scenario.js";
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
