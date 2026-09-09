import type { S3Client } from "@aws-sdk/client-s3";
import { isCloudflareR2Endpoint } from "../../shared/providerInference.js";
import type { ConnectionMetadata } from "../../shared/types.js";

export interface ProviderCapabilities {
  conditionalMultipartCopy: boolean;
  conditionalSourceDelete: boolean;
  copyObjectTaggingDirective: boolean;
  copyObjectTaggingFallback: boolean;
  objectTagging: boolean;
  serverSideCopy: boolean;
  singleCopyObject: boolean;
}

const DEFAULT_PROVIDER_CAPABILITIES: ProviderCapabilities = {
  conditionalMultipartCopy: false,
  conditionalSourceDelete: false,
  copyObjectTaggingDirective: true,
  copyObjectTaggingFallback: true,
  objectTagging: true,
  serverSideCopy: true,
  singleCopyObject: true,
};

const PROVIDER_CAPABILITIES: Partial<
  Record<ConnectionMetadata["provider"], Partial<ProviderCapabilities>>
> = {
  minio: { conditionalMultipartCopy: true },
  "digitalocean-spaces": { conditionalMultipartCopy: true },
  "cloudflare-r2": {
    copyObjectTaggingDirective: false,
    copyObjectTaggingFallback: true,
    objectTagging: false,
    serverSideCopy: false,
    singleCopyObject: false,
  },
};

export function providerCapabilitiesFor(
  connection: Pick<ConnectionMetadata, "provider" | "endpoint">,
): ProviderCapabilities {
  return {
    ...DEFAULT_PROVIDER_CAPABILITIES,
    ...PROVIDER_CAPABILITIES[connection.provider],
    ...(isAwsS3Connection(connection)
      ? { conditionalMultipartCopy: true, conditionalSourceDelete: true }
      : {}),
    ...(isCloudflareR2Endpoint(connection.endpoint) ? PROVIDER_CAPABILITIES["cloudflare-r2"] : {}),
  };
}

// The SDK can resolve an ambient AWS_ENDPOINT_URL[_S3] or shared-config
// endpoint when Bucky leaves the canonical AWS endpoint to region resolution.
// Check that effective endpoint as well as the saved provider template.
export async function providerCapabilitiesForClient(
  connection: Pick<ConnectionMetadata, "provider" | "endpoint">,
  client: S3Client,
): Promise<ProviderCapabilities> {
  let endpoint = connection.endpoint;
  if (typeof client.config.endpoint === "function") {
    const resolved = await client.config.endpoint();
    endpoint = `${resolved.protocol}//${resolved.hostname}${resolved.port ? `:${resolved.port}` : ""}${resolved.path ?? "/"}`;
  } else if (!client.config.ignoreConfiguredEndpointUrls) {
    endpoint = (await client.config.serviceConfiguredEndpoint?.()) ?? endpoint;
  }
  return providerCapabilitiesFor({ ...connection, endpoint });
}

// Do not infer delete preconditions from generic S3 compatibility: some providers
// silently ignore If-Match. AWS documents support for general-purpose buckets:
// https://docs.aws.amazon.com/AmazonS3/latest/API/API_DeleteObject.html
function isAwsS3Connection(connection: Pick<ConnectionMetadata, "provider" | "endpoint">): boolean {
  if (connection.provider !== "aws-s3") return false;
  if (!connection.endpoint.trim()) return true;
  try {
    const endpoint = new URL(connection.endpoint);
    return (
      endpoint.protocol === "https:" &&
      /^s3(?:[.-][a-z0-9-]+)*\.amazonaws\.com(?:\.cn)?$/u.test(endpoint.hostname) &&
      endpoint.pathname === "/" &&
      !endpoint.port &&
      !endpoint.search &&
      !endpoint.hash
    );
  } catch {
    return false;
  }
}

export function copyObjectTaggingDirective(
  capabilities: ProviderCapabilities,
): { TaggingDirective: "COPY" } | Record<string, never> {
  return capabilities.copyObjectTaggingDirective ? { TaggingDirective: "COPY" } : {};
}

export function ensureObjectTaggingSupported(
  connection: Pick<ConnectionMetadata, "provider" | "endpoint">,
): void {
  if (!providerCapabilitiesFor(connection).objectTagging) {
    throw new Error("Object tags are not supported by this provider.");
  }
}
