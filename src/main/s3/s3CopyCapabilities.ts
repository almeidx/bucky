import { isCloudflareR2Endpoint } from "../../shared/providerInference.js";
import type { ConnectionMetadata } from "../../shared/types.js";

export interface ProviderCapabilities {
  copyObjectTaggingDirective: boolean;
  copyObjectTaggingFallback: boolean;
  objectTagging: boolean;
  serverSideCopy: boolean;
  singleCopyObject: boolean;
}

const DEFAULT_PROVIDER_CAPABILITIES: ProviderCapabilities = {
  copyObjectTaggingDirective: true,
  copyObjectTaggingFallback: true,
  objectTagging: true,
  serverSideCopy: true,
  singleCopyObject: true,
};

const PROVIDER_CAPABILITIES: Partial<
  Record<ConnectionMetadata["provider"], Partial<ProviderCapabilities>>
> = {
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
    ...(isCloudflareR2Endpoint(connection.endpoint) ? PROVIDER_CAPABILITIES["cloudflare-r2"] : {}),
  };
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
