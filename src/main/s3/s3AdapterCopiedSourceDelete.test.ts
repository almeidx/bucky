import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../shared/types.js";
import type { CopiedSourceIdentity } from "./s3CopyOperationTypes.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

const connectionId = "conn" as ConnectionId;
const sourceIdentity: CopiedSourceIdentity = { etag: '"copied-etag"', size: 42 };
const awsConnection = { provider: "aws-s3", endpoint: "https://s3.amazonaws.com" } as const;

describe("S3Adapter copied source deletion", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it.each([
    "",
    "https://s3.amazonaws.com",
    "https://s3.eu-west-1.amazonaws.com",
    "https://s3.cn-north-1.amazonaws.com.cn",
  ])(
    "conditionally deletes the copied source at the verified AWS endpoint %s",
    async (endpoint) => {
      const adapter = await createAdapter({}, { ...awsConnection, endpoint });
      const controller = new AbortController();
      awsMock.send.mockResolvedValue({});

      const outcome = await adapter.deleteCopiedSource(
        connectionId,
        "source",
        " original.bin ",
        sourceIdentity,
        { abortSignal: controller.signal },
      );

      expect(outcome).toEqual(
        expect.objectContaining({ key: " original.bin ", status: "succeeded" }),
      );
      expect(awsMock.send).toHaveBeenCalledTimes(1);
      expect(awsMock.send).toHaveBeenCalledWith(
        expect.objectContaining({
          input: { Bucket: "source", Key: " original.bin ", IfMatch: sourceIdentity.etag },
          constructor: expect.objectContaining({ name: "DeleteObjectCommand" }),
        }),
        { abortSignal: controller.signal },
      );
    },
  );

  it.each([
    { name: "PreconditionFailed", statusCode: 412, message: "original was retained" },
    {
      name: "ConditionalRequestConflict",
      statusCode: 409,
      message: "deletion could not be confirmed",
    },
    { name: "NotImplemented", statusCode: 501, message: "deletion could not be confirmed" },
  ])(
    "fails the move without an unconditional retry after $name",
    async ({ name, statusCode, message }) => {
      const adapter = await createAdapter({}, awsConnection);
      awsMock.send.mockRejectedValue({
        name,
        message: "Source deletion was rejected.",
        $metadata: { httpStatusCode: statusCode },
      });

      const outcome = await adapter.deleteCopiedSource(
        connectionId,
        "source",
        "original.bin",
        sourceIdentity,
      );

      expect(outcome).toEqual(expect.objectContaining({ key: "original.bin", status: "failed" }));
      expect(outcome.message).toContain(message);
      expect(awsMock.send).toHaveBeenCalledTimes(1);
      expect(awsMock.send).toHaveBeenCalledWith(
        expect.objectContaining({
          input: { Bucket: "source", Key: "original.bin", IfMatch: sourceIdentity.etag },
        }),
        { abortSignal: undefined },
      );
    },
  );

  it("reports an uncertain deletion after a lost response without claiming the source was retained", async () => {
    const adapter = await createAdapter({}, awsConnection);
    awsMock.send.mockRejectedValue(new Error("Connection closed before the response arrived."));

    const outcome = await adapter.deleteCopiedSource(
      connectionId,
      "source",
      "original.bin",
      sourceIdentity,
    );

    expect(outcome.status).toBe("failed");
    expect(outcome.message).toContain("deletion could not be confirmed");
    expect(outcome.message).not.toContain("retained");
    expect(awsMock.send).toHaveBeenCalledTimes(1);
  });

  const unsupportedConnections: Array<Pick<ConnectionMetadata, "provider" | "endpoint">> = [
    { provider: "custom", endpoint: "https://s3.example.test" },
    { provider: "cloudflare-r2", endpoint: "https://account.r2.cloudflarestorage.com" },
    { provider: "minio", endpoint: "http://127.0.0.1:9000" },
    { provider: "digitalocean-spaces", endpoint: "https://nyc3.digitaloceanspaces.com" },
    { provider: "backblaze-b2", endpoint: "https://s3.us-west-004.backblazeb2.com" },
    { provider: "wasabi", endpoint: "https://s3.eu-central-1.wasabisys.com" },
    { provider: "aws-s3", endpoint: "https://s3.example.test" },
    { provider: "aws-s3", endpoint: "https://s3.amazonaws.com.example.test" },
    { provider: "aws-s3", endpoint: "http://s3.amazonaws.com" },
    { provider: "aws-s3", endpoint: "https://s3.amazonaws.com/proxy" },
  ];

  it.each(unsupportedConnections)(
    "retains sources for unverified $provider endpoint $endpoint",
    async (connection) => {
      const adapter = await createAdapter({}, connection);
      awsMock.send.mockResolvedValue({});

      const outcome = await adapter.deleteCopiedSource(
        connectionId,
        "source",
        "original.bin",
        sourceIdentity,
      );

      expect(outcome).toEqual(expect.objectContaining({ key: "original.bin", status: "failed" }));
      expect(outcome.message).toContain("conditional delete support");
      expect(awsMock.send).not.toHaveBeenCalled();
    },
  );

  it.each(["revision-1", "null"])(
    "retains version %s without deleting its history or current key",
    async (versionId) => {
      const adapter = await createAdapter({}, awsConnection);

      const outcome = await adapter.deleteCopiedSource(connectionId, "source", "original.bin", {
        ...sourceIdentity,
        versionId,
      });

      expect(outcome).toEqual(expect.objectContaining({ key: "original.bin", status: "failed" }));
      expect(outcome.message).toContain("versioned source");
      expect(awsMock.send).not.toHaveBeenCalled();
    },
  );

  it.each([
    { label: "missing identity", identity: undefined },
    { label: "missing ETag", identity: { size: 42 } },
    { label: "empty ETag", identity: { etag: "", size: 42 } },
    { label: "wildcard ETag", identity: { etag: "*", size: 42 } },
    { label: "whitespace ETag", identity: { etag: " \t ", size: 42 } },
    { label: "whitespace-wrapped wildcard ETag", identity: { etag: " * ", size: 42 } },
    { label: "non-string ETag", identity: { etag: 123, size: 42 } },
    { label: "multiple ETags", identity: { etag: '"copied-etag", *', size: 42 } },
    { label: "ETag containing a newline", identity: { etag: '"copied\netag"', size: 42 } },
    { label: "missing source size", identity: { etag: '"copied-etag"' } },
  ])("retains the source when the copy returns $label", async ({ identity }) => {
    const adapter = await createAdapter({}, awsConnection);
    awsMock.send.mockResolvedValue({});

    const outcome = await adapter.deleteCopiedSource(
      connectionId,
      "source",
      "original.bin",
      identity as unknown as CopiedSourceIdentity,
    );

    expect(outcome).toEqual(expect.objectContaining({ key: "original.bin", status: "failed" }));
    expect(outcome.message).toContain("retained");
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
