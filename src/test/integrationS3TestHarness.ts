import { mkdir, readFile } from "node:fs/promises";
import { Agent as HttpsAgent, get as httpsGet } from "node:https";
import { join } from "node:path";
import { Readable } from "node:stream";
import { expect } from "vitest";
import type { OperationQueue } from "../main/operations/operationQueue.js";
import type { AppPaths } from "../main/app/paths.js";
import { waitForReport } from "../main/operations/operationQueueTestUtils.js";
import type { S3Adapter } from "../main/s3/s3Adapter.js";
import type { ConnectionId, OperationReport } from "../shared/types.js";

export { waitForReport };

export const required = [
  "BUCKY_TEST_S3_ENDPOINT",
  "BUCKY_TEST_S3_ACCESS_KEY",
  "BUCKY_TEST_S3_SECRET_KEY",
  "BUCKY_TEST_S3_BUCKET",
];
export const tlsRequired = [...required, "BUCKY_TEST_S3_CUSTOM_CA_BUNDLE"];

export function reportIntegrationSkip(suite: string, names: string[]): boolean {
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    console.warn(`[integration] skipping "${suite}": missing ${missing.join(", ")}`);
  }
  return missing.length > 0;
}

export async function createIntegrationPaths(root: string): Promise<AppPaths> {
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
  return paths;
}

export function chunk<T>(items: T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    batches.push(items.slice(index, index + size));
  }
  return batches;
}

export function optionalBoundedPositiveIntegerEnv(name: string, max: number): number | undefined {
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

export function expectRetainedSourceReport(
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
          message:
            "This provider does not have verified conditional delete support; original was retained.",
        },
      },
    ],
  });
}

export async function exerciseOptionalMultipartRename(input: {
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
  const multipartRenamed = await input.adapter.headObject(
    input.connectionId,
    input.bucket,
    input.destinationKey,
  );
  expect(multipartRenamed.size).toBe(input.thresholdBytes + 1);
  await expect(
    input.adapter.headObject(input.connectionId, input.bucket, input.sourceKey),
  ).resolves.toMatchObject({ size: input.thresholdBytes + 1 });
  const rootListingAfterMultipartRename = await input.adapter.listPrefix({
    connectionId: input.connectionId,
    bucket: input.bucket,
    prefix: input.prefix,
  });
  expect(rootListingAfterMultipartRename.rows.some((row) => row.key === input.sourceKey)).toBe(
    true,
  );
}

export async function fetchPresignedJson(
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

export function failingReadableAfter(value: string): Readable {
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
