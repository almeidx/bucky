/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { Mock } from "vitest";

type MockFn<T extends (...args: any[]) => any> = Mock<T>;

type AwsMock = {
  clientConfigs: unknown[];
  send: MockFn<(...args: any[]) => any>;
  sendClientConfigs: unknown[];
  signedUrl: MockFn<(...args: any[]) => any>;
};

type ConfigCollectorMock = {
  configs: unknown[];
};

type PreviewCodecMock = {
  decode: MockFn<(bytes: Buffer, encoding: BufferEncoding | string) => string>;
  detect: MockFn<(bytes: Buffer) => unknown>;
};

export const awsMock: AwsMock = {
  clientConfigs: [] as unknown[],
  sendClientConfigs: [] as unknown[],
  send: vi.fn(),
  signedUrl: vi.fn(),
};

export const httpHandlerMock: ConfigCollectorMock = {
  configs: [] as unknown[],
};

export const proxyAgentMock: ConfigCollectorMock = {
  configs: [] as unknown[],
};

export const previewCodecMock: PreviewCodecMock = {
  detect: vi.fn(),
  decode: vi.fn(),
};

vi.doMock("@aws-sdk/client-s3", () => {
  class Command {
    readonly input: unknown;
    constructor(input: unknown) {
      this.input = input;
    }
  }
  class S3Client {
    readonly config: unknown;
    constructor(config: unknown) {
      this.config = config;
      awsMock.clientConfigs.push(config);
    }
    send(command: unknown, options?: unknown) {
      awsMock.sendClientConfigs.push(this.config);
      return awsMock.send(command, options);
    }
  }
  class CreateMultipartUploadCommand extends Command {}
  class UploadPartCopyCommand extends Command {}
  class CompleteMultipartUploadCommand extends Command {}
  class AbortMultipartUploadCommand extends Command {}
  class ListBucketsCommand extends Command {}
  class HeadBucketCommand extends Command {}
  class DeleteBucketCommand extends Command {}
  class ListObjectsV2Command extends Command {}
  class HeadObjectCommand extends Command {}
  class GetBucketVersioningCommand extends Command {}
  class GetObjectTaggingCommand extends Command {}
  class PutObjectTaggingCommand extends Command {}
  class DeleteObjectTaggingCommand extends Command {}
  class GetObjectCommand extends Command {}
  class DeleteObjectCommand extends Command {}
  class DeleteObjectsCommand extends Command {}
  class CopyObjectCommand extends Command {}
  class PutObjectCommand extends Command {}
  const StorageClass = {
    DEEP_ARCHIVE: "DEEP_ARCHIVE",
    EXPRESS_ONEZONE: "EXPRESS_ONEZONE",
    FSX_ONTAP: "FSX_ONTAP",
    FSX_OPENZFS: "FSX_OPENZFS",
    GLACIER: "GLACIER",
    GLACIER_IR: "GLACIER_IR",
    INTELLIGENT_TIERING: "INTELLIGENT_TIERING",
    ONEZONE_IA: "ONEZONE_IA",
    OUTPOSTS: "OUTPOSTS",
    REDUCED_REDUNDANCY: "REDUCED_REDUNDANCY",
    SNOW: "SNOW",
    STANDARD: "STANDARD",
    STANDARD_IA: "STANDARD_IA",
  };
  return {
    S3Client,
    CreateMultipartUploadCommand,
    UploadPartCopyCommand,
    CompleteMultipartUploadCommand,
    AbortMultipartUploadCommand,
    ListBucketsCommand,
    HeadBucketCommand,
    DeleteBucketCommand,
    ListObjectsV2Command,
    HeadObjectCommand,
    GetBucketVersioningCommand,
    GetObjectTaggingCommand,
    PutObjectTaggingCommand,
    DeleteObjectTaggingCommand,
    GetObjectCommand,
    DeleteObjectCommand,
    DeleteObjectsCommand,
    CopyObjectCommand,
    PutObjectCommand,
    StorageClass,
  };
});

vi.doMock("@smithy/node-http-handler", () => {
  class NodeHttpHandler {
    readonly config: unknown;
    constructor(config: unknown) {
      this.config = config;
      httpHandlerMock.configs.push(config);
    }
  }
  return { NodeHttpHandler };
});

vi.doMock("proxy-agent", () => {
  class ProxyAgent {
    readonly options: unknown;
    constructor(options: unknown) {
      this.options = options;
      proxyAgentMock.configs.push(options);
    }
  }
  return { ProxyAgent };
});

vi.doMock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: awsMock.signedUrl,
}));

vi.doMock("chardet", () => ({
  detect: previewCodecMock.detect,
}));

vi.doMock("iconv-lite", () => ({
  decode: previewCodecMock.decode,
}));

export function resetS3AdapterTestHarnessMocks(): void {
  awsMock.clientConfigs.length = 0;
  awsMock.sendClientConfigs.length = 0;
  awsMock.send.mockReset();
  awsMock.signedUrl.mockReset();
  httpHandlerMock.configs.length = 0;
  proxyAgentMock.configs.length = 0;
  previewCodecMock.detect.mockReset();
  previewCodecMock.decode.mockReset();
  previewCodecMock.detect.mockImplementation(() => undefined);
  previewCodecMock.decode.mockImplementation((bytes: Buffer, encoding: BufferEncoding | string) =>
    bytes.toString(encoding as BufferEncoding),
  );
}
