import type { ConnectionId } from "../../shared/types.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";

export interface S3ObjectDataHost {
	bundle: (connectionId: ConnectionId, bucket?: string) => Promise<S3ClientBundle>;
	runSdk: <T>(connectionId: ConnectionId, fn: () => Promise<T>) => Promise<T>;
}

export interface RecursiveObjectSummary {
	key: string;
	size?: number;
	etag?: string;
	lastModified?: string;
}
