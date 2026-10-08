import type { ConnectionId } from "../../shared/types.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";

export interface S3ObjectMetadataHost {
	bundle: (connectionId: ConnectionId, bucket?: string) => Promise<S3ClientBundle>;
	runSdk: <T>(connectionId: ConnectionId, fn: () => Promise<T>) => Promise<T>;
}
