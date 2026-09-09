import { S3Client } from "@aws-sdk/client-s3";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { Agent as HttpAgent } from "node:http";
import { Agent as HttpsAgent } from "node:https";
import { readFile } from "node:fs/promises";
import { ProxyAgent } from "proxy-agent";
import { getProxyForUrl } from "proxy-from-env";
import { APP_NAME, APP_VERSION } from "../../shared/constants.js";
import type { ConnectionMetadata, SecretPayload } from "../../shared/types.js";

export interface S3ClientBundle {
  client: S3Client;
  connection: ConnectionMetadata;
  secret: SecretPayload;
}

export async function createS3ClientBundle(input: {
  connection: ConnectionMetadata;
  secret: SecretPayload;
  bucket?: string;
}): Promise<S3ClientBundle> {
  const region =
    input.bucket && input.connection.bucketRegions[input.bucket]
      ? input.connection.bucketRegions[input.bucket]
      : input.connection.region;
  const client = new S3Client({
    endpoint: s3ClientEndpoint(input.connection.endpoint),
    region,
    forcePathStyle: input.connection.addressing === "path",
    credentials: {
      accessKeyId: input.secret.accessKeyId,
      secretAccessKey: input.secret.secretAccessKey,
      sessionToken: input.secret.sessionToken,
    },
    requestHandler: await createRequestHandler(input.connection),
    customUserAgent: `${APP_NAME}/${APP_VERSION} Electron/${
      process.versions.electron ?? "unknown"
    }`,
  });
  return { client, connection: input.connection, secret: input.secret };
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

async function createRequestHandler(connection: ConnectionMetadata): Promise<NodeHttpHandler> {
  const ca = connection.customCaBundlePath
    ? await readCustomCaBundle(connection.customCaBundlePath)
    : undefined;
  const httpAgent = new ProxyAgent({
    httpAgent: new HttpAgent({ keepAlive: true }),
    httpsAgent: new HttpsAgent({
      keepAlive: true,
      ca,
      rejectUnauthorized: !connection.skipTlsVerify,
    }),
    getProxyForUrl,
  });
  const httpsAgent = new ProxyAgent({
    httpAgent: new HttpAgent({ keepAlive: true }),
    httpsAgent: new HttpsAgent({
      keepAlive: true,
      ca,
      rejectUnauthorized: !connection.skipTlsVerify,
    }),
    getProxyForUrl,
  });
  // Request options reach the endpoint TLS handshake, including inside a tunnel.
  // Keep them out of ProxyAgent's constructor options: those configure the proxy
  // connection itself and must retain its independent certificate verification.
  httpsAgent.options = {
    ...httpsAgent.options,
    ca,
    rejectUnauthorized: !connection.skipTlsVerify,
  };
  return new NodeHttpHandler({ httpAgent, httpsAgent });
}

async function readCustomCaBundle(path: string): Promise<Buffer> {
  try {
    return await readFile(path);
  } catch (error) {
    throw new Error(`Custom CA bundle could not be read: ${path}`, { cause: error });
  }
}
