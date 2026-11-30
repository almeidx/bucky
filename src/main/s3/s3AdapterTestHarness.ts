/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { Mock } from "vitest";
import type { ConnectionId, ConnectionMetadata, SecretPayload } from "../../shared/types.js";
import type { ConfigStore } from "../config/configStore.js";
import type { Logger } from "../logging/logger.js";
import type { SecretStore } from "../security/secretStore.js";
import type { S3Adapter, S3AdapterOptions } from "./s3Adapter.js";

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
	decode: MockFn<(bytes: Buffer, encoding: string) => string>;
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
	previewCodecMock.decode.mockImplementation((bytes: Buffer, encoding: string) =>
		bytes.toString(encoding as BufferEncoding),
	);
}

export async function createAdapter(
	secretPatch: Partial<SecretPayload> = {},
	connectionPatch: Partial<ConnectionMetadata> = {},
	loadSecret?: (connection: ConnectionMetadata) => Promise<SecretPayload>,
	options?: S3AdapterOptions,
): Promise<
	S3Adapter & {
		configStoreMock: {
			findConnection: MockFn<(id: ConnectionId) => ConnectionMetadata>;
			patchConnection: MockFn<(...args: unknown[]) => unknown>;
			patchConnectionValidation: MockFn<ConfigStore["patchConnectionValidation"]>;
		};
		loggerMock: Logger;
		secretStoreMock: SecretStore;
	}
> {
	const { S3Adapter } = await import("./s3Adapter.js");
	const connection: ConnectionMetadata = {
		id: "conn" as ConnectionId,
		displayName: "Test",
		provider: "minio",
		endpoint: "http://127.0.0.1:9000",
		region: "us-east-1",
		addressing: "path",
		maskedAccessKeyId: "AKIA...TEST",
		skipTlsVerify: false,
		acceptedHttpWarning: true,
		acceptedTlsWarning: false,
		pinnedBuckets: ["bucket"],
		bucketRegions: {},
		status: "verified",
		secretStorage: "plaintext",
		createdAt: "2026-06-06T00:00:00.000Z",
		updatedAt: "2026-06-06T00:00:00.000Z",
		...connectionPatch,
	};
	const configStore = {
		findConnection: vi.fn(() => connection),
		patchConnection: vi.fn(),
		patchConnectionValidation: vi.fn<ConfigStore["patchConnectionValidation"]>(),
	};
	const secretStore = {
		loadSecret: vi.fn(
			loadSecret ??
				(async () => ({
					accessKeyId: "AKIA_TEST",
					secretAccessKey: "secret",
					...secretPatch,
				})),
		),
	} as unknown as SecretStore;
	const logger = {
		addDiagnostic: vi.fn(),
		warn: vi.fn(),
	} as unknown as Logger;
	return Object.assign(new S3Adapter(configStore as unknown as ConfigStore, secretStore, logger, options), {
		configStoreMock: configStore,
		secretStoreMock: secretStore,
		loggerMock: logger,
	});
}
