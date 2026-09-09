import type { S3Client } from "@aws-sdk/client-s3";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "vitest";
import type { Logger } from "../main/logging/logger.js";
import { OperationQueue } from "../main/operations/operationQueue.js";
import type { OwnedPartialFile } from "../main/storage/ownedPartialFile.js";
import type { S3Adapter } from "../main/s3/s3Adapter.js";
import type { ConnectionId } from "../shared/types.js";
import type { S3IntegrationScenario } from "./integrationS3ScenarioModel.js";
import { failingReadableAfter, waitForReport } from "./integrationS3TestHarness.js";

export async function exerciseS3IntegrationResumeFlow(input: {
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
  let ownedPart: OwnedPartialFile | undefined;
  const resumeQueue = new OperationQueue(resumeAdapter, logger, {
    register: async (file) => {
      ownedPart = file;
    },
    unregister: async () => undefined,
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
