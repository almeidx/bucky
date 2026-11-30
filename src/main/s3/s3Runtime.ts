import { readFile } from "node:fs/promises";
import { Agent as HttpAgent } from "node:http";
import { Agent as HttpsAgent } from "node:https";
import { S3Client } from "@aws-sdk/client-s3";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { ProxyAgent } from "proxy-agent";
import { getProxyForUrl } from "proxy-from-env";
import { APP_NAME, APP_VERSION } from "../../shared/constants.js";
import type { ConnectionId, ConnectionMetadata, SecretPayload } from "../../shared/types.js";
import type { ConfigStore } from "../config/configStore.js";
import { warnBestEffort, type Logger } from "../logging/logger.js";
import type { SecretStore } from "../security/secretStore.js";
import { ConnectionOperationLimiter } from "./connectionOperationLimiter.js";

export interface S3ClientBundle {
	client: S3Client;
	connection: ConnectionMetadata;
	secret: SecretPayload;
}

// Everything a client is built from besides credentials. `createS3Client` sees
// nothing else of the connection, so the cache fingerprint (this object,
// serialized) covers every input that can make a cached client stale.
interface S3ClientSettings {
	endpoint: string;
	region: string;
	addressing: ConnectionMetadata["addressing"];
	skipTlsVerify: boolean;
	customCaBundlePath: string | undefined;
}

type S3ClientCacheEntry = Pick<S3ClientBundle, "client" | "secret"> & {
	fingerprint: string;
};

export function effectiveRegion(
	connection: Pick<ConnectionMetadata, "region" | "bucketRegions">,
	bucket?: string,
): string {
	return (bucket && connection.bucketRegions[bucket]) || connection.region;
}

/**
 * What every S3 operation runs against: the stored connections, one cached
 * client per connection and effective region, and one SDK limiter per connection.
 */
export class S3Runtime {
	private readonly clientCache = new Map<string, Promise<S3ClientCacheEntry>>();
	private readonly limiter = new ConnectionOperationLimiter();

	constructor(
		readonly configStore: ConfigStore,
		private readonly secretStore: SecretStore,
		readonly logger: Logger,
	) {}

	connection(connectionId: ConnectionId): ConnectionMetadata {
		const connection = this.configStore.findConnection(connectionId);
		if (!connection) {
			throw new Error("Connection not found.");
		}
		return connection;
	}

	async bundle(connectionId: ConnectionId, bucket?: string): Promise<S3ClientBundle> {
		const connection = this.connection(connectionId);
		const settings: S3ClientSettings = {
			endpoint: connection.endpoint,
			region: effectiveRegion(connection, bucket),
			addressing: connection.addressing,
			skipTlsVerify: connection.skipTlsVerify,
			customCaBundlePath: connection.customCaBundlePath,
		};
		const cacheKey = `${connectionId}\u0000${settings.region}`;
		const fingerprint = JSON.stringify(settings);

		while (true) {
			const cachedPromise = this.clientCache.get(cacheKey);
			if (cachedPromise) {
				let cached: S3ClientCacheEntry;
				try {
					cached = await cachedPromise;
				} catch (error) {
					if (this.clientCache.get(cacheKey) === cachedPromise) {
						this.clientCache.delete(cacheKey);
					}
					throw error;
				}
				if (this.clientCache.get(cacheKey) !== cachedPromise) {
					continue;
				}
				if (cached.fingerprint === fingerprint) {
					return { client: cached.client, connection, secret: cached.secret };
				}
				this.clientCache.delete(cacheKey);
				this.destroyClientBestEffort(cached.client);
			}

			const pending = this.createClientCacheEntry(connection, settings, fingerprint);
			this.clientCache.set(cacheKey, pending);
			try {
				const created = await pending;
				if (this.clientCache.get(cacheKey) !== pending) {
					continue;
				}
				return { client: created.client, connection, secret: created.secret };
			} catch (error) {
				if (this.clientCache.get(cacheKey) === pending) {
					this.clientCache.delete(cacheKey);
				}
				throw error;
			}
		}
	}

	runSdk<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T> {
		return this.limiter.run(connectionId, fn);
	}

	invalidate(connectionId?: ConnectionId): void {
		const prefix = connectionId === undefined ? undefined : `${connectionId}\u0000`;
		for (const [key, entry] of this.clientCache) {
			if (prefix !== undefined && !key.startsWith(prefix)) {
				continue;
			}
			this.clientCache.delete(key);
			void entry.then(
				({ client }) => this.destroyClientBestEffort(client),
				() => undefined,
			);
		}
	}

	async markSuccessfulOperation(connection: ConnectionMetadata, message: string): Promise<void> {
		if (connection.status === "verified") {
			return;
		}
		await this.configStore.patchConnectionValidation(connection, {
			ok: true,
			checkedAt: new Date().toISOString(),
			message,
		});
	}

	private destroyClientBestEffort(client: S3Client): void {
		try {
			client.destroy();
		} catch (error) {
			warnBestEffort(this.logger, "Failed to destroy cached S3 client", error);
		}
	}

	private async createClientCacheEntry(
		connection: ConnectionMetadata,
		settings: S3ClientSettings,
		fingerprint: string,
	): Promise<S3ClientCacheEntry> {
		const secret = await this.secretStore.loadSecret(connection);
		const client = await createS3Client(settings, secret);
		return { client, fingerprint, secret };
	}
}

async function createS3Client(settings: S3ClientSettings, secret: SecretPayload): Promise<S3Client> {
	return new S3Client({
		endpoint: s3ClientEndpoint(settings.endpoint),
		region: settings.region,
		forcePathStyle: settings.addressing === "path",
		credentials: {
			accessKeyId: secret.accessKeyId,
			secretAccessKey: secret.secretAccessKey,
			sessionToken: secret.sessionToken,
		},
		requestHandler: await createRequestHandler(settings),
		customUserAgent: `${APP_NAME}/${APP_VERSION} Electron/${process.versions.electron ?? "unknown"}`,
	});
}

function s3ClientEndpoint(endpoint: string): string | undefined {
	const value = endpoint.trim();
	if (!value) {
		return undefined;
	}
	try {
		const parsed = new URL(value);
		if (
			parsed.protocol === "https:" &&
			parsed.hostname.toLowerCase() === "s3.amazonaws.com" &&
			parsed.pathname === "/" &&
			!parsed.search &&
			!parsed.hash
		) {
			return undefined;
		}
	} catch {
		// Preserve invalid endpoint text for the SDK's existing validation path.
	}
	return value;
}

async function createRequestHandler(
	settings: Pick<S3ClientSettings, "skipTlsVerify" | "customCaBundlePath">,
): Promise<NodeHttpHandler> {
	const ca = settings.customCaBundlePath ? await readCustomCaBundle(settings.customCaBundlePath) : undefined;
	// A request takes its keep-alive from the agent it is issued on, so the routing
	// agents need it as well as the direct-route agents that pool the connections.
	const httpAgent = new RoutingAgent({
		keepAlive: true,
		httpAgent: new HttpAgent({ keepAlive: true }),
		httpsAgent: new HttpsAgent({
			keepAlive: true,
			ca,
			rejectUnauthorized: !settings.skipTlsVerify,
		}),
		getProxyForUrl,
	});
	const httpsAgent = new RoutingAgent({
		keepAlive: true,
		httpAgent: new HttpAgent({ keepAlive: true }),
		httpsAgent: new HttpsAgent({
			keepAlive: true,
			ca,
			rejectUnauthorized: !settings.skipTlsVerify,
		}),
		getProxyForUrl,
	});
	// Request options reach the endpoint TLS handshake, including inside a tunnel.
	// Keep them out of ProxyAgent's constructor options: those configure the proxy
	// connection itself and must retain its independent certificate verification.
	httpsAgent.options = {
		...httpsAgent.options,
		ca,
		rejectUnauthorized: !settings.skipTlsVerify,
	};
	return new NodeHttpHandler({ httpAgent, httpsAgent });
}

/** `ProxyAgent.destroy()` closes its proxy agents but not the direct-route agents, whose pooled sockets must go with the client. */
class RoutingAgent extends ProxyAgent {
	override destroy(): void {
		this.httpAgent.destroy();
		this.httpsAgent.destroy();
		super.destroy();
	}
}

async function readCustomCaBundle(path: string): Promise<Buffer> {
	try {
		return await readFile(path);
	} catch (error) {
		throw new Error(`Custom CA bundle could not be read: ${path}`, { cause: error });
	}
}
