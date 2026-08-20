import type {
  BucketSummary,
  ConnectionId,
  HeadObjectDetails,
  ListPrefixInput,
  ListPrefixResult,
} from "../../shared/types.js";
import type { ConfigStore } from "../config/configStore.js";
import type { Logger } from "../logging/logger.js";
import type { S3OperationOptions } from "./s3AdapterIdentityInputs.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";

export interface S3AdapterHostContext {
  configStore: ConfigStore;
  logger: Logger;
  multipartCopyThresholdBytes: number;
  bundle(connectionId: ConnectionId, bucket?: string): Promise<S3ClientBundle>;
  runSdk<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T>;
  listBuckets(connectionId: ConnectionId): Promise<BucketSummary[]>;
  listPrefix(input: ListPrefixInput, options?: S3OperationOptions): Promise<ListPrefixResult>;
  headObject(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    includeTags?: boolean,
    options?: S3OperationOptions,
  ): Promise<HeadObjectDetails>;
  bucketVersioning(
    connectionId: ConnectionId,
    bucket: string,
    options?: S3OperationOptions,
  ): Promise<string | undefined>;
  getTags(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    options?: S3OperationOptions,
  ): Promise<Record<string, string>>;
}
