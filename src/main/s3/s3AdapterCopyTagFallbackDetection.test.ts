import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter copy tag fallback detection", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("reads nested provider error details before retrying tag-copy requests", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const unsupported = Object.assign(new Error("NotImplemented"), {
      $response: {
        body: "<Error><Code>NotImplemented</Code><Header>x-amz-tagging-directive</Header><Value>COPY</Value></Error>",
      },
    });
    awsMock.send.mockRejectedValueOnce(unsupported).mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "api/meta.json",
      destinationBucket: "bucket",
      destinationKey: "api/meta2.json",
    });

    expect(awsMock.send).toHaveBeenCalledTimes(2);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ TaggingDirective: "COPY" }),
    );
    expect(awsMock.send.mock.calls[1]?.[0]?.constructor.name).toBe("CopyObjectCommand");
    expect(awsMock.send.mock.calls[1]?.[0]?.input).not.toHaveProperty("TaggingDirective");
  });

  it("handles cyclic provider error details when detecting unsupported tag-copy", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const unsupported = {
      Code: "NotImplemented",
      Header: "x-amz-tagging-directive",
      Value: "COPY",
      retryable: false,
      attempts: 1,
      diagnostic: { envelope: { provider: { response: { detail: { truncated: true } } } } },
      nested: {} as Record<string, unknown>,
    };
    unsupported.nested.self = unsupported;
    awsMock.send.mockRejectedValueOnce(unsupported).mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "api/meta.json",
      destinationBucket: "bucket",
      destinationKey: "api/meta2.json",
    });

    expect(awsMock.send).toHaveBeenCalledTimes(2);
    expect(awsMock.send.mock.calls[1]?.[0]?.constructor.name).toBe("CopyObjectCommand");
    expect(awsMock.send.mock.calls[1]?.[0]?.input).not.toHaveProperty("TaggingDirective");
  });

  it("surfaces headerless copy retry failures unrelated to tag-copy support", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const unsupported = Object.assign(new Error("x-amz-tagging-directive is not supported"), {
      Code: "NotImplemented",
    });
    awsMock.send
      .mockRejectedValueOnce(unsupported)
      .mockRejectedValueOnce(new Error("Access denied"));

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "api/meta.txt",
        destinationBucket: "dest",
        destinationKey: "api/meta2.txt",
      }),
    ).rejects.toThrow("Access denied");

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "CopyObjectCommand",
      "CopyObjectCommand",
    ]);
  });

  it("retries copy when a provider returns a string tag-copy rejection", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    awsMock.send
      .mockRejectedValueOnce("x-amz-tagging-directive is not supported")
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "api/meta.json",
      destinationBucket: "bucket",
      destinationKey: "api/meta2.json",
    });

    expect(awsMock.send).toHaveBeenCalledTimes(2);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ TaggingDirective: "COPY" }),
    );
    expect(awsMock.send.mock.calls[1]?.[0]?.input).not.toHaveProperty("TaggingDirective");
  });

  it("does not retry copy failures that are unrelated to tag-copy support", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    awsMock.send.mockRejectedValueOnce(new Error("Access denied"));

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "bucket",
        sourceKey: "api/meta.json",
        destinationBucket: "bucket",
        destinationKey: "api/meta2.json",
      }),
    ).rejects.toThrow("Access denied");

    expect(awsMock.send).toHaveBeenCalledTimes(1);
  });

  it("keeps tag-copy directives for custom endpoints that are blank or unparseable", async () => {
    const blankEndpointAdapter = await createAdapter({}, { provider: "custom", endpoint: " " });
    const malformedEndpointAdapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "::::" },
    );
    awsMock.send.mockResolvedValue({});

    for (const adapter of [blankEndpointAdapter, malformedEndpointAdapter]) {
      await adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "bucket",
        sourceKey: "api/meta.json",
        destinationBucket: "bucket",
        destinationKey: "api/meta2.json",
      });
    }

    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ TaggingDirective: "COPY" }),
    );
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual(
      expect.objectContaining({ TaggingDirective: "COPY" }),
    );
  });
});
