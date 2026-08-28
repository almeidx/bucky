import { ListObjectsV2Command } from "@aws-sdk/client-s3";
import { describe, expect, it } from "vitest";
import type { ConnectionId, ConnectionMetadata, ProviderTemplateId } from "../../shared/types.js";
import { createS3ClientBundle } from "./s3ClientFactory.js";

describe("S3 client endpoint resolution", () => {
  it.each([
    {
      case: "canonical AWS endpoint",
      endpoint: "https://s3.amazonaws.com",
      provider: "aws-s3" as const,
      expectedHostname: "example-bucket.s3.eu-central-1.amazonaws.com",
    },
    {
      case: "canonical AWS endpoint selected through the custom provider",
      endpoint: "https://s3.amazonaws.com/",
      provider: "custom" as const,
      expectedHostname: "example-bucket.s3.eu-central-1.amazonaws.com",
    },
    {
      case: "user-edited AWS provider endpoint",
      endpoint: "https://objects.example.test",
      provider: "aws-s3" as const,
      expectedHostname: "example-bucket.objects.example.test",
    },
    {
      case: "custom provider endpoint",
      endpoint: "https://custom.example.test",
      provider: "custom" as const,
      expectedHostname: "example-bucket.custom.example.test",
    },
  ])("targets the expected hostname for a $case", async (testCase) => {
    await expect(requestHostname(testCase.provider, testCase.endpoint)).resolves.toBe(
      testCase.expectedHostname,
    );
  });
});

async function requestHostname(
  provider: ProviderTemplateId,
  endpoint: string,
): Promise<string | undefined> {
  const { client } = await createS3ClientBundle({
    bucket: "example-bucket",
    connection: connection(provider, endpoint),
    secret: { accessKeyId: "TEST", secretAccessKey: "TEST" },
  });
  const captured = new Error("Request captured.");
  let hostname: string | undefined;
  client.middlewareStack.add(
    () => async (args) => {
      hostname = (args.request as { hostname?: string }).hostname;
      throw captured;
    },
    { name: "captureRequestHostname", step: "finalizeRequest" },
  );
  const error = await client.send(new ListObjectsV2Command({ Bucket: "example-bucket" })).then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBe(captured);
  client.destroy();
  return hostname;
}

function connection(provider: ProviderTemplateId, endpoint: string): ConnectionMetadata {
  return {
    id: "connection-1" as ConnectionId,
    displayName: "AWS S3",
    provider,
    endpoint,
    region: "us-east-1",
    addressing: "virtual",
    maskedAccessKeyId: "TEST",
    skipTlsVerify: false,
    acceptedHttpWarning: false,
    acceptedTlsWarning: false,
    pinnedBuckets: [],
    bucketRegions: { "example-bucket": "eu-central-1" },
    status: "verified",
    secretStorage: "keyring",
    createdAt: "2026-08-28T00:00:00.000Z",
    updatedAt: "2026-08-28T00:00:00.000Z",
  };
}
