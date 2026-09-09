import { Readable } from "node:stream";
import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

const GiB = 1024 ** 3;
const input = {
  connectionId: "conn" as ConnectionId,
  sourceBucket: "source",
  sourceKey: "folder/a +b.bin",
  destinationBucket: "dest",
  destinationKey: "copy.bin",
  size: 6 * GiB,
};

function commands(name: string) {
  return awsMock.send.mock.calls
    .filter(([command]) => command.constructor.name === name)
    .map(([command]) => command.input);
}

function mockCopySource(head: Record<string, unknown>) {
  awsMock.send.mockImplementation(async (command) => {
    switch (command.constructor.name) {
      case "HeadObjectCommand":
        return head;
      case "GetObjectTaggingCommand":
        return { TagSet: [{ Key: "team", Value: "storage" }] };
      case "CreateMultipartUploadCommand":
        return { UploadId: "upload" };
      case "UploadPartCopyCommand":
        return { CopyPartResult: { ETag: `"part-${command.input.PartNumber}"` } };
      default:
        return {};
    }
  });
}

describe("copy source identity", () => {
  beforeEach(resetS3AdapterTestHarnessMocks);

  it.each([
    { listed: 6 * GiB, fresh: 10 * GiB },
    { listed: 10 * GiB, fresh: 6 * GiB },
    { listed: 1, fresh: 10 * GiB },
    { listed: undefined, fresh: 10 * GiB },
  ])(
    "copies the complete fresh $fresh bytes after listing $listed bytes",
    async ({ listed, fresh }) => {
      const adapter = await createAdapter();
      mockCopySource({ ContentLength: fresh, ETag: '"fresh"' });
      const result = await adapter.copyObject({
        ...input,
        size: listed,
        captureSourceIdentity: true,
      });

      const parts = commands("UploadPartCopyCommand");
      let nextByte = 0;
      for (const part of parts) {
        const [, start, end] = /^bytes=(\d+)-(\d+)$/u.exec(part.CopySourceRange)!;
        expect(Number(start)).toBe(nextByte);
        nextByte = Number(end) + 1;
        expect(part.CopySourceIfMatch).toBe('"fresh"');
      }
      expect(nextByte).toBe(fresh);
      expect(commands("CompleteMultipartUploadCommand")).toHaveLength(1);
      expect(result.sourceIdentity).toEqual({ size: fresh, etag: '"fresh"' });
    },
  );

  it.each([0, 2])(
    "uses a conditioned single copy when the source shrinks to %i bytes",
    async (size) => {
      const adapter = await createAdapter();
      mockCopySource({ ContentLength: size, ETag: '"small"' });
      const result = await adapter.copyObject(input);
      expect(commands("CreateMultipartUploadCommand")).toHaveLength(0);
      expect(commands("CopyObjectCommand")).toEqual([
        expect.objectContaining({ CopySourceIfMatch: '"small"' }),
      ]);
      expect(result.sourceIdentity).toEqual({ etag: '"small"', size });
    },
  );

  it("pins the same version on every part and the tag read", async () => {
    const adapter = await createAdapter();
    mockCopySource({ ContentLength: 6 * GiB, ETag: '"revision"', VersionId: "v +/?=" });
    const result = await adapter.copyObject(input);
    expect(commands("GetObjectTaggingCommand")).toEqual([
      { Bucket: "source", Key: input.sourceKey, VersionId: "v +/?=" },
    ]);
    expect(commands("UploadPartCopyCommand")).toEqual([
      expect.objectContaining({
        CopySource: "source/folder/a%20%2Bb.bin?versionId=v%20%2B%2F%3F%3D",
        CopySourceIfMatch: '"revision"',
      }),
      expect.objectContaining({
        CopySource: "source/folder/a%20%2Bb.bin?versionId=v%20%2B%2F%3F%3D",
        CopySourceIfMatch: '"revision"',
      }),
    ]);
    expect(result.sourceIdentity?.versionId).toBe("v +/?=");
  });

  it.each([1, 2])(
    "aborts instead of completing mixed revisions when the source changes before part %i",
    async (changedPart) => {
      const adapter = await createAdapter();
      let currentEtag = '"initial"';
      awsMock.send.mockImplementation(async (command) => {
        switch (command.constructor.name) {
          case "HeadObjectCommand":
            return { ContentLength: 6 * GiB, ETag: currentEtag };
          case "GetObjectTaggingCommand":
            return {};
          case "CreateMultipartUploadCommand":
            return { UploadId: "upload" };
          case "UploadPartCopyCommand":
            if (command.input.PartNumber === changedPart) currentEtag = '"replacement"';
            if (command.input.CopySourceIfMatch !== currentEtag) {
              throw Object.assign(new Error("Source changed"), {
                name: "PreconditionFailed",
                $metadata: { httpStatusCode: 412 },
              });
            }
            return { CopyPartResult: { ETag: '"first"' } };
          default:
            return {};
        }
      });
      await expect(adapter.copyObject(input)).rejects.toThrow("Source changed");
      expect(commands("UploadPartCopyCommand")).toHaveLength(changedPart);
      expect(commands("CompleteMultipartUploadCommand")).toHaveLength(0);
      expect(commands("AbortMultipartUploadCommand")).toHaveLength(1);
      expect(commands("GetObjectCommand")).toHaveLength(0);
      expect(commands("DeleteObjectCommand")).toHaveLength(0);
    },
  );

  it.each([
    { ContentLength: undefined, ETag: '"e"' },
    { ContentLength: -1, ETag: '"e"' },
    { ContentLength: Number.NaN, ETag: '"e"' },
    { ContentLength: 1.5, ETag: '"e"' },
    { ContentLength: Number.MAX_SAFE_INTEGER + 1, ETag: '"e"' },
    { ContentLength: 6 * GiB, ETag: undefined },
    { ContentLength: 6 * GiB, ETag: "*" },
    { ContentLength: 6 * GiB, ETag: '"e"', VersionId: 123 },
    { ContentLength: 6 * GiB, ETag: '"e"', VersionId: " " },
  ])("rejects unusable HEAD identity before starting a destination upload: %j", async (head) => {
    const adapter = await createAdapter();
    mockCopySource(head);
    await expect(adapter.copyObject(input)).rejects.toThrow("valid source size and ETag");
    expect(commands("CreateMultipartUploadCommand")).toHaveLength(0);
    expect(commands("CopyObjectCommand")).toHaveLength(0);
  });

  it("returns the streamed revision after aborting an unsupported multipart copy", async () => {
    const adapter = await createAdapter({}, {}, undefined, { multipartCopyThresholdBytes: 1 });
    const body = Readable.from(["new"]);
    awsMock.send.mockImplementation(async (command) => {
      switch (command.constructor.name) {
        case "HeadObjectCommand":
          return { ContentLength: 2, ETag: '"old"' };
        case "GetObjectTaggingCommand":
          return {};
        case "CreateMultipartUploadCommand":
          return { UploadId: "upload" };
        case "UploadPartCopyCommand":
          throw Object.assign(new Error("UploadPartCopy is not implemented"), {
            Code: "NotImplemented",
          });
        case "GetObjectCommand":
          return { Body: body, ContentLength: 3, ETag: '"new"' };
        default:
          return {};
      }
    });
    const result = await adapter.copyObject({ ...input, size: 2 });
    expect(commands("AbortMultipartUploadCommand")).toHaveLength(1);
    expect(commands("CompleteMultipartUploadCommand")).toHaveLength(0);
    expect(commands("PutObjectCommand")[0]).toEqual(
      expect.objectContaining({ Body: body, ContentLength: 3 }),
    );
    expect(result.sourceIdentity).toEqual({ size: 3, etag: '"new"' });
  });

  it("streams when the provider has no verified multipart source conditions", async () => {
    const adapter = await createAdapter({}, { provider: "custom" }, undefined, {
      multipartCopyThresholdBytes: 1,
    });
    awsMock.send
      .mockResolvedValueOnce({ ContentLength: 2, ETag: '"head"' })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ Body: Readable.from(["new"]), ContentLength: 3, ETag: '"stream"' })
      .mockResolvedValueOnce({});
    const result = await adapter.copyObject({ ...input, size: 2 });
    expect(commands("CreateMultipartUploadCommand")).toHaveLength(0);
    expect(commands("PutObjectCommand")).toHaveLength(1);
    expect(result.sourceIdentity).toEqual({ size: 3, etag: '"stream"' });
  });
});
