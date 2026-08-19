import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

type Adapter = Awaited<ReturnType<typeof createAdapter>>;

describe("S3Adapter tags", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("rejects object tag APIs locally for providers that do not implement them", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "cloudflare-r2",
        endpoint: "https://account.r2.cloudflarestorage.com",
        region: "auto",
      },
    );

    await expect(adapter.getTags("conn" as ConnectionId, "bucket", "key")).rejects.toThrow(
      "Object tags are not supported by this provider.",
    );
    await expect(
      adapter.putTags("conn" as ConnectionId, "bucket", "key", { env: "prod" }),
    ).rejects.toThrow("Object tags are not supported by this provider.");

    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("normalizes tag read identity before provider reads", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      TagSet: [
        { Key: "env", Value: "prod" },
        { Key: "empty", Value: "" },
      ],
    });

    const result = await adapter.getTags(" conn " as ConnectionId, " bucket ", " key ");

    expect(result).toEqual({ empty: "", env: "prod" });
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("GetObjectTaggingCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: " key ",
      }),
    );
  });

  it("treats omitted provider tag sets as empty", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({});

    const result = await adapter.getTags("conn" as ConnectionId, "bucket", "key");

    expect(result).toEqual({});
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("GetObjectTaggingCommand");
  });

  it("writes and deletes tags through distinct SDK commands", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValue({});

    await adapter.putTags(" conn " as ConnectionId, " bucket ", " key ", { env: "prod" });
    await adapter.putTags("conn" as ConnectionId, "bucket", "key", {});

    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("PutObjectTaggingCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: " key ",
      }),
    );
    expect(awsMock.send.mock.calls[1]?.[0]?.constructor.name).toBe("DeleteObjectTaggingCommand");
  });

  it("passes abort signals through tag read and write SDK calls", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    awsMock.send
      .mockResolvedValueOnce({ TagSet: [{ Key: "env", Value: "prod" }] })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({});

    await adapter.getTags("conn" as ConnectionId, "bucket", "key", {
      abortSignal: controller.signal,
    });
    await adapter.putTags(
      "conn" as ConnectionId,
      "bucket",
      "key",
      { env: "prod" },
      {
        abortSignal: controller.signal,
      },
    );
    await adapter.putTags(
      "conn" as ConnectionId,
      "bucket",
      "key",
      {},
      {
        abortSignal: controller.signal,
      },
    );

    expect(awsMock.send.mock.calls[0]?.[1]).toEqual({ abortSignal: controller.signal });
    expect(awsMock.send.mock.calls[1]?.[1]).toEqual({ abortSignal: controller.signal });
    expect(awsMock.send.mock.calls[2]?.[1]).toEqual({ abortSignal: controller.signal });
  });

  it("does not normalize tag keys as user metadata keys before provider writes", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValue({});

    await adapter.putTags("conn" as ConnectionId, "bucket", "key", {
      "x-amz-meta-env": "stage",
      env: "prod",
    });

    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("PutObjectTaggingCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Tagging: {
          TagSet: [
            { Key: "x-amz-meta-env", Value: "stage" },
            { Key: "env", Value: "prod" },
          ],
        },
      }),
    );
  });

  it("rejects oversized tag sets instead of truncating them", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.putTags(
        "conn" as ConnectionId,
        "bucket",
        "key",
        Object.fromEntries(Array.from({ length: 11 }, (_, index) => [`key${index}`, "value"])),
      ),
    ).rejects.toThrow("at most 10 tags");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("rejects malformed tag maps before provider writes", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.putTags("conn" as ConnectionId, "bucket", "key", ["env=prod"] as unknown as Record<
        string,
        string
      >),
    ).rejects.toThrow("Tags must be an object.");
    await expect(
      adapter.putTags("conn" as ConnectionId, "bucket", "key", {
        env: 123 as unknown as string,
      }),
    ).rejects.toThrow("Tag values must be strings.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it.each([
    {
      label: "tag write blank connection ids",
      invoke: (adapter: Adapter) =>
        adapter.putTags(" " as ConnectionId, "bucket", "key", { env: "prod" }),
      message: "Connection id must not be empty.",
    },
    {
      label: "tag write non-string buckets",
      invoke: (adapter: Adapter) =>
        adapter.putTags("conn" as ConnectionId, {} as unknown as string, "key", { env: "prod" }),
      message: "Bucket must be a string.",
    },
    {
      label: "tag write empty object keys",
      invoke: (adapter: Adapter) =>
        adapter.putTags("conn" as ConnectionId, "bucket", "", { env: "prod" }),
      message: "Object key must not be empty.",
    },
    {
      label: "tag read blank connection ids",
      invoke: (adapter: Adapter) => adapter.getTags(" " as ConnectionId, "bucket", "key"),
      message: "Connection id must not be empty.",
    },
    {
      label: "tag read non-string buckets",
      invoke: (adapter: Adapter) =>
        adapter.getTags("conn" as ConnectionId, null as unknown as string, "key"),
      message: "Bucket must be a string.",
    },
    {
      label: "tag read empty object keys",
      invoke: (adapter: Adapter) => adapter.getTags("conn" as ConnectionId, "bucket", ""),
      message: "Object key must not be empty.",
    },
  ])("rejects $label before provider access", async ({ invoke, message }) => {
    const adapter = await createAdapter();

    await expect(invoke(adapter)).rejects.toThrow(message);

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("rejects case-insensitive duplicate tag keys before provider writes", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.putTags("conn" as ConnectionId, "bucket", "key", { Env: "stage", env: "prod" }),
    ).rejects.toThrow("Tag keys are case-insensitive and must be unique");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
