import { CreateBucketCommand } from "@aws-sdk/client-s3";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { reportIntegrationSkip, required, waitForReport } from "./integrationS3TestHarness.js";
import {
  createBuckyS3IntegrationRuntime,
  createS3IntegrationSeedClient,
  readS3IntegrationEnvironment,
} from "./integrationS3Runtime.js";
import { cleanupS3IntegrationScenario } from "./integrationS3ScenarioCleanup.js";
import { createS3IntegrationScenario } from "./integrationS3ScenarioModel.js";
import { seedS3IntegrationObjects } from "./integrationS3ScenarioSeed.js";
import { exerciseS3IntegrationMutationFlow } from "./integrationS3MutationFlow.js";
import { exerciseS3IntegrationReadFlow } from "./integrationS3ReadFlow.js";
import { exerciseS3IntegrationResumeFlow } from "./integrationS3ResumeFlow.js";

describe.skipIf(reportIntegrationSkip("MinIO/S3 integration", required))(
  "MinIO/S3 integration",
  () => {
    it("exercises read, download, write, and destructive flows through Bucky", async () => {
      const environment = readS3IntegrationEnvironment();
      const { bucket, customCaBundlePath, multipartCopyThresholdBytes } = environment;
      const scenario = createS3IntegrationScenario();
      const { prefix, key, crossBucket, uploadPrefix, uploadFileKey, uploadNestedKey } = scenario;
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
        const { adapter, connectionId, logger, queue } = await createBuckyS3IntegrationRuntime(
          root,
          environment,
        );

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
          connectionId,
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
          connectionId,
          bucket,
          prefix: uploadPrefix,
        });
        expect(uploadedPrefix.rows.map((row) => row.key).sort()).toEqual([
          `${uploadPrefix}local-dir/`,
          uploadFileKey,
        ]);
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
  },
);
