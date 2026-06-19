import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectsCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { Agent as HttpsAgent, get as httpsGet } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { ConfigStore } from "../main/configStore.js";
import { Logger } from "../main/logger.js";
import { OperationQueue } from "../main/operationQueue.js";
import type { AppPaths } from "../main/paths.js";
import { S3Adapter } from "../main/s3Adapter.js";
import { SecretStore } from "../main/secretStore.js";
import type { ConnectionId } from "../shared/types.js";

const required = [
  "BUCKY_TEST_S3_ENDPOINT",
  "BUCKY_TEST_S3_ACCESS_KEY",
  "BUCKY_TEST_S3_SECRET_KEY",
  "BUCKY_TEST_S3_BUCKET",
];
const tlsRequired = [...required, "BUCKY_TEST_S3_CUSTOM_CA_BUNDLE"];

describe.skipIf(required.some((name) => !process.env[name]))("MinIO/S3 integration", () => {
  it("exercises read, download, write, and destructive flows through Bucky", async () => {
    const endpoint = process.env.BUCKY_TEST_S3_ENDPOINT!;
    const accessKeyId = process.env.BUCKY_TEST_S3_ACCESS_KEY!;
    const secretAccessKey = process.env.BUCKY_TEST_S3_SECRET_KEY!;
    const region = process.env.BUCKY_TEST_S3_REGION ?? "us-east-1";
    const bucket = process.env.BUCKY_TEST_S3_BUCKET!;
    const customCaBundlePath = process.env.BUCKY_TEST_S3_CUSTOM_CA_BUNDLE;
    const multipartCopyThresholdBytes = optionalBoundedPositiveIntegerEnv(
      "BUCKY_TEST_S3_MULTIPART_COPY_THRESHOLD_BYTES",
      1024 * 1024,
    );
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
    const seedClient = new S3Client({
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
    let root: string | undefined;
    let crossBucketCreated = false;

    try {
      await seedClient.send(new CreateBucketCommand({ Bucket: crossBucket }));
      crossBucketCreated = true;
      await seedClient.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: JSON.stringify({ ok: true }),
          ContentType: "application/json",
        }),
      );
      await seedClient.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: resumeDownloadKey,
          Body: resumeDownloadBody,
          ContentType: "text/plain",
        }),
      );
      await seedClient.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: renameSourceKey,
          Body: "rename me",
          ContentType: "text/plain",
        }),
      );
      if (multipartCopyThresholdBytes !== undefined) {
        await seedClient.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: multipartRenameSourceKey,
            Body: Buffer.alloc(multipartCopyThresholdBytes + 1, "m"),
            ContentType: "text/plain",
          }),
        );
      }
      await seedClient.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: crossBucketSourceKey,
          Body: "move across buckets",
          ContentType: "text/plain",
        }),
      );
      await seedClient.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: copySourceKey,
          Body: "copy me",
          ContentType: "text/plain",
        }),
      );
      for (const objectKey of copyPrefixKeys) {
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
          Key: crossBucketCopySourceKey,
          Body: "copy across buckets",
          ContentType: "text/plain",
        }),
      );
      await seedClient.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: deleteKey,
          Body: "delete me",
          ContentType: "text/plain",
        }),
      );
      for (const objectKey of deletePrefixKeys) {
        await seedClient.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: objectKey,
            Body: "delete prefix item",
            ContentType: "text/plain",
          }),
        );
      }
      for (const batch of chunk(pagedKeys, 50)) {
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

      root = await mkdtemp(join(tmpdir(), "bucky-s3-"));
      const downloadRoot = join(root, "downloads");
      const paths: AppPaths = {
        configDir: root,
        stateDir: root,
        logDir: join(root, "logs"),
        tempDir: join(root, "tmp"),
        configFile: join(root, "config.toml"),
        stateFile: join(root, "state.json"),
        partialRegistryFile: join(root, "partials.json"),
      };
      await mkdir(paths.logDir, { recursive: true });
      await mkdir(paths.tempDir, { recursive: true });
      await mkdir(downloadRoot, { recursive: true });

      const configStore = new ConfigStore(paths);
      await configStore.load();
      const connection = await configStore.upsertConnection({
        displayName: "Local MinIO",
        provider: "minio",
        endpoint,
        region,
        addressing: "path",
        ...(customCaBundlePath ? { customCaBundlePath } : {}),
        skipTlsVerify: false,
        acceptedHttpWarning: true,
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
      const queue = new OperationQueue(adapter, logger);

      const validation = await adapter.testConnection(connection.id);
      expect(validation.ok).toBe(true);

      const buckets = await adapter.listBuckets(connection.id);
      expect(buckets).toContainEqual(
        expect.objectContaining({
          name: bucket,
          status: "verified",
          manuallyPinned: false,
        }),
      );
      await expect(adapter.headBucket(connection.id, bucket)).resolves.toBeUndefined();

      const listed = await adapter.listPrefix({
        connectionId: connection.id,
        bucket,
        prefix,
      });
      expect(listed.rows.some((row) => row.key === key)).toBe(true);

      const firstPage = await adapter.listPrefix({
        connectionId: connection.id,
        bucket,
        prefix: pagedPrefix,
      });
      expect(firstPage.isTruncated).toBe(true);
      expect(firstPage.continuationToken).toBeDefined();
      expect(firstPage.rows).toHaveLength(1000);
      const secondPage = await adapter.listPrefix({
        connectionId: connection.id,
        bucket,
        prefix: pagedPrefix,
        continuationToken: firstPage.continuationToken,
      });
      expect(secondPage.isTruncated).toBe(false);
      expect(secondPage.rows).toHaveLength(1);

      const head = await adapter.headObject(connection.id, bucket, key);
      expect(head.contentType).toContain("json");
      await expect(
        adapter.headObject(connection.id, bucket, `${prefix}missing.txt`),
      ).rejects.toEqual(
        expect.objectContaining({
          category: "not-found",
          hint: expect.stringContaining("object-vs-prefix ambiguity"),
        }),
      );

      const jump = await adapter.directJump(connection.id, bucket, key);
      expect(jump.treatedAs).toBe("object");
      expect(jump.selectedKey).toBe(key);

      const presigned = await adapter.presign({
        connectionId: connection.id,
        bucket,
        key,
        expiresInSeconds: 60,
      });
      const presignedResponse = await fetchPresignedJson(presigned.url, customCaBundlePath);
      expect(presignedResponse.status).toBe(200);
      expect(presignedResponse.body).toEqual({ ok: true });

      const downloadReport = await queue.startDownload({
        connectionId: connection.id,
        bucket,
        keys: [key],
        prefixes: [],
        destination: downloadRoot,
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, downloadReport.id);
      expect(queue.reports.find((report) => report.id === downloadReport.id)?.status).toBe(
        "succeeded",
      );
      await expect(readFile(join(downloadRoot, prefix, "manifest.json"), "utf8")).resolves.toBe(
        JSON.stringify({ ok: true }),
      );

      const uploadRoot = join(root, "uploads-source");
      const uploadFilePath = join(uploadRoot, "local.txt");
      const uploadDirectoryPath = join(uploadRoot, "local-dir");
      await mkdir(join(uploadDirectoryPath, "nested"), { recursive: true });
      await writeFile(uploadFilePath, "local upload");
      await writeFile(join(uploadDirectoryPath, "nested", "data.csv"), "id,value\n1,ok\n");
      const uploadReport = await queue.startUpload({
        connectionId: connection.id,
        bucket,
        prefix: uploadPrefix,
        paths: [uploadFilePath, uploadDirectoryPath],
        conflictPolicy: "overwrite",
      });
      await waitForReport(queue, uploadReport.id);
      expect(queue.reports.find((report) => report.id === uploadReport.id)?.status).toBe(
        "succeeded",
      );
      const uploadedPrefix = await adapter.listPrefix({
        connectionId: connection.id,
        bucket,
        prefix: uploadPrefix,
      });
      expect(uploadedPrefix.rows.map((row) => row.key).sort()).toEqual([
        `${uploadPrefix}local-dir/`,
        uploadFileKey,
      ]);
      const uploadedNestedPrefix = await adapter.listPrefix({
        connectionId: connection.id,
        bucket,
        prefix: `${uploadPrefix}local-dir/nested/`,
      });
      expect(uploadedNestedPrefix.rows.map((row) => row.key)).toEqual([uploadNestedKey]);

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
                if (
                  command.constructor.name === "GetObjectCommand" &&
                  command.input?.Key === resumeDownloadKey
                ) {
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
      const resumeQueue = new OperationQueue(resumeAdapter, logger);
      const failedResumeReport = await resumeQueue.startDownload({
        connectionId: connection.id,
        bucket,
        keys: [resumeDownloadKey],
        prefixes: [],
        destination: downloadRoot,
        conflictPolicy: "overwrite",
      });
      await waitForReport(resumeQueue, failedResumeReport.id);
      const failedResumeTransfer = resumeQueue.transfers[0]!;
      expect(failedResumeTransfer.status).toBe("failed");
      const resumeFinalPath = join(downloadRoot, prefix, "range-resume.txt");
      const resumePartPath = `${resumeFinalPath}.part`;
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

      await adapter.putTags(connection.id, bucket, key, {
        env: "integration",
        team: "bucky",
      });
      await expect(adapter.getTags(connection.id, bucket, key)).resolves.toMatchObject({
        env: "integration",
        team: "bucky",
      });
      await adapter.putTags(connection.id, bucket, key, {});
      await expect(adapter.getTags(connection.id, bucket, key)).resolves.toEqual({});

      await adapter.rewriteMetadata({
        connectionId: connection.id,
        bucket,
        key,
        contentType: "application/vnd.bucky.integration+json",
        userMetadata: { integration: "true" },
      });
      const rewritten = await adapter.headObject(connection.id, bucket, key);
      expect(rewritten.contentType).toBe("application/vnd.bucky.integration+json");
      expect(rewritten.metadata.integration).toBe("true");

      const copyReport = await queue.startRename(connection.id, {
        operation: "copy",
        sourceBucket: bucket,
        destinationBucket: bucket,
        remoteConflictPolicy: "overwrite",
        items: [
          {
            sourceKey: copySourceKey,
            destinationKey: copyDestinationKey,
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
      await expect(adapter.headObject(connection.id, bucket, copySourceKey)).resolves.toMatchObject(
        {
          contentType: expect.stringContaining("text"),
          key: copySourceKey,
          size: "copy me".length,
        },
      );
      await expect(
        adapter.headObject(connection.id, bucket, copyDestinationKey),
      ).resolves.toMatchObject({
        contentType: expect.stringContaining("text"),
        key: copyDestinationKey,
        size: "copy me".length,
      });

      const prefixCopyReport = await queue.startRename(connection.id, {
        operation: "copy",
        sourceBucket: bucket,
        destinationBucket: bucket,
        remoteConflictPolicy: "overwrite",
        items: [],
        prefixItems: [{ sourcePrefix: copyPrefix, destinationPrefix: copyPrefixDestination }],
        requiresMultipartCopy: false,
        warning: "copy without delete",
      });
      await waitForReport(queue, prefixCopyReport.id);
      expect(queue.reports.find((report) => report.id === prefixCopyReport.id)).toEqual(
        expect.objectContaining({
          kind: "copy",
          status: "succeeded",
          succeeded: copyPrefixKeys.length,
          failed: 0,
        }),
      );
      for (const objectKey of copyPrefixKeys) {
        await expect(adapter.headObject(connection.id, bucket, objectKey)).resolves.toMatchObject({
          key: objectKey,
          size: "copy prefix item".length,
        });
      }
      for (const objectKey of copyPrefixDestinationKeys) {
        await expect(adapter.headObject(connection.id, bucket, objectKey)).resolves.toMatchObject({
          key: objectKey,
          size: "copy prefix item".length,
        });
      }

      const crossBucketCopyReport = await queue.startRename(connection.id, {
        operation: "copy",
        sourceBucket: bucket,
        destinationBucket: crossBucket,
        remoteConflictPolicy: "overwrite",
        items: [
          {
            sourceKey: crossBucketCopySourceKey,
            destinationKey: crossBucketCopyDestinationKey,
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
        adapter.headObject(connection.id, bucket, crossBucketCopySourceKey),
      ).resolves.toMatchObject({
        key: crossBucketCopySourceKey,
        size: "copy across buckets".length,
      });
      await expect(
        adapter.headObject(connection.id, crossBucket, crossBucketCopyDestinationKey),
      ).resolves.toMatchObject({
        key: crossBucketCopyDestinationKey,
        size: "copy across buckets".length,
      });

      const renameReport = await queue.startRename(connection.id, {
        sourceBucket: bucket,
        destinationBucket: bucket,
        remoteConflictPolicy: "overwrite",
        items: [
          {
            sourceKey: renameSourceKey,
            destinationKey: renameDestinationKey,
            deleteOriginalAfterCopy: true,
          },
        ],
        requiresMultipartCopy: false,
        warning: "copy then delete",
      });
      await waitForReport(queue, renameReport.id);
      expect(queue.reports.find((report) => report.id === renameReport.id)?.status).toBe(
        "succeeded",
      );
      const renamedListing = await adapter.listPrefix({
        connectionId: connection.id,
        bucket,
        prefix: `${prefix}renamed/`,
      });
      expect(renamedListing.rows.some((row) => row.key === renameDestinationKey)).toBe(true);
      const rootListingAfterRename = await adapter.listPrefix({
        connectionId: connection.id,
        bucket,
        prefix,
      });
      expect(rootListingAfterRename.rows.some((row) => row.key === renameSourceKey)).toBe(false);

      await exerciseOptionalMultipartRename({
        thresholdBytes: multipartCopyThresholdBytes,
        queue,
        adapter,
        connectionId: connection.id,
        bucket,
        prefix,
        sourceKey: multipartRenameSourceKey,
        destinationKey: multipartRenameDestinationKey,
      });

      const crossBucketRenameReport = await queue.startRename(connection.id, {
        sourceBucket: bucket,
        destinationBucket: crossBucket,
        remoteConflictPolicy: "overwrite",
        items: [
          {
            sourceKey: crossBucketSourceKey,
            destinationKey: crossBucketDestinationKey,
            deleteOriginalAfterCopy: true,
          },
        ],
        requiresMultipartCopy: false,
        warning: "copy then delete",
      });
      await waitForReport(queue, crossBucketRenameReport.id);
      expect(queue.reports.find((report) => report.id === crossBucketRenameReport.id)?.status).toBe(
        "succeeded",
      );
      const crossBucketListing = await adapter.listPrefix({
        connectionId: connection.id,
        bucket: crossBucket,
        prefix,
      });
      expect(crossBucketListing.rows.some((row) => row.key === crossBucketDestinationKey)).toBe(
        true,
      );
      const crossBucketHead = await adapter.headObject(
        connection.id,
        crossBucket,
        crossBucketDestinationKey,
      );
      expect(crossBucketHead.contentType).toContain("text");
      const sourceListingAfterCrossBucketRename = await adapter.listPrefix({
        connectionId: connection.id,
        bucket,
        prefix,
      });
      expect(
        sourceListingAfterCrossBucketRename.rows.some((row) => row.key === crossBucketSourceKey),
      ).toBe(false);

      const deleteReport = await queue.startDelete({
        connectionId: connection.id,
        bucket,
        keys: [deleteKey],
        prefixes: [deletePrefix],
      });
      await waitForReport(queue, deleteReport.id);
      expect(queue.reports.find((report) => report.id === deleteReport.id)).toEqual(
        expect.objectContaining({
          status: "succeeded",
          succeeded: 3,
        }),
      );
      const deletedPrefixListing = await adapter.listPrefix({
        connectionId: connection.id,
        bucket,
        prefix: deletePrefix,
      });
      expect(deletedPrefixListing.rows).toHaveLength(0);
    } finally {
      for (const batch of chunk(cleanupKeys, 1000)) {
        await seedClient
          .send(
            new DeleteObjectsCommand({
              Bucket: bucket,
              Delete: { Objects: batch.map((objectKey) => ({ Key: objectKey })) },
            }),
          )
          .catch(() => undefined);
      }
      if (crossBucketCreated) {
        for (const batch of chunk(crossBucketCleanupKeys, 1000)) {
          await seedClient
            .send(
              new DeleteObjectsCommand({
                Bucket: crossBucket,
                Delete: { Objects: batch.map((objectKey) => ({ Key: objectKey })) },
              }),
            )
            .catch(() => undefined);
        }
        await seedClient
          .send(new DeleteBucketCommand({ Bucket: crossBucket }))
          .catch(() => undefined);
      }
      if (root) {
        await rm(root, { recursive: true, force: true });
      }
    }
  });
});

describe.skipIf(tlsRequired.some((name) => !process.env[name]))("MinIO/S3 TLS integration", () => {
  it("validates self-signed HTTPS with a custom CA and explicit skip-TLS fallback", async () => {
    const endpoint = process.env.BUCKY_TEST_S3_ENDPOINT!;
    const accessKeyId = process.env.BUCKY_TEST_S3_ACCESS_KEY!;
    const secretAccessKey = process.env.BUCKY_TEST_S3_SECRET_KEY!;
    const region = process.env.BUCKY_TEST_S3_REGION ?? "us-east-1";
    const bucket = process.env.BUCKY_TEST_S3_BUCKET!;
    const customCaBundlePath = process.env.BUCKY_TEST_S3_CUSTOM_CA_BUNDLE!;
    const root = await mkdtemp(join(tmpdir(), "bucky-s3-tls-"));
    const paths: AppPaths = {
      configDir: root,
      stateDir: root,
      logDir: join(root, "logs"),
      tempDir: join(root, "tmp"),
      configFile: join(root, "config.toml"),
      stateFile: join(root, "state.json"),
      partialRegistryFile: join(root, "partials.json"),
    };
    await mkdir(paths.logDir, { recursive: true });
    await mkdir(paths.tempDir, { recursive: true });

    try {
      const configStore = new ConfigStore(paths);
      await configStore.load();
      const customCaConnection = await configStore.upsertConnection({
        displayName: "Local MinIO TLS CA",
        provider: "minio",
        endpoint,
        region,
        addressing: "path",
        customCaBundlePath,
        skipTlsVerify: false,
        acceptedHttpWarning: true,
        pinnedBuckets: [bucket],
        secret: { accessKeyId, secretAccessKey },
      });
      await configStore.patchConnection({
        ...customCaConnection,
        secretStorage: "plaintext",
        plaintextSecret: {
          accessKeyId,
          secretAccessKey,
          disclosureAcceptedAt: new Date().toISOString(),
        },
      });
      const skipTlsConnection = await configStore.upsertConnection({
        displayName: "Local MinIO TLS Skip",
        provider: "minio",
        endpoint,
        region,
        addressing: "path",
        skipTlsVerify: true,
        acceptedHttpWarning: true,
        pinnedBuckets: [bucket],
        secret: { accessKeyId, secretAccessKey },
      });
      await configStore.patchConnection({
        ...skipTlsConnection,
        secretStorage: "plaintext",
        plaintextSecret: {
          accessKeyId,
          secretAccessKey,
          disclosureAcceptedAt: new Date().toISOString(),
        },
      });
      const secretStore = new SecretStore(configStore);
      const logger = new Logger(paths);
      const adapter = new S3Adapter(configStore, secretStore, logger);

      await expect(adapter.testConnection(customCaConnection.id)).resolves.toMatchObject({
        ok: true,
      });
      await expect(adapter.headBucket(customCaConnection.id, bucket)).resolves.toBeUndefined();
      await expect(adapter.testConnection(skipTlsConnection.id)).resolves.toMatchObject({
        ok: true,
      });
      await expect(adapter.headBucket(skipTlsConnection.id, bucket)).resolves.toBeUndefined();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

async function waitForReport(queue: OperationQueue, id: string): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const report = queue.reports.find((item) => item.id === id);
    if (report && ["succeeded", "failed", "canceled"].includes(report.status)) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("Operation report did not finish.");
}

function chunk<T>(items: T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    batches.push(items.slice(index, index + size));
  }
  return batches;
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
  expect(input.queue.reports.find((report) => report.id === multipartRenameReport.id)?.status).toBe(
    "succeeded",
  );
  const multipartRenamed = await input.adapter.headObject(
    input.connectionId,
    input.bucket,
    input.destinationKey,
  );
  expect(multipartRenamed.size).toBe(input.thresholdBytes + 1);
  const rootListingAfterMultipartRename = await input.adapter.listPrefix({
    connectionId: input.connectionId,
    bucket: input.bucket,
    prefix: input.prefix,
  });
  expect(rootListingAfterMultipartRename.rows.some((row) => row.key === input.sourceKey)).toBe(
    false,
  );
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
    const request = httpsGet(
      url,
      { agent: new HttpsAgent({ keepAlive: true, ca }) },
      (response) => {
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
      },
    );
    request.on("error", reject);
    request.end();
  });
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
