import type { ProviderTemplateId } from "./types.js";

const PROVIDER_NAME_ALIASES: Record<string, ProviderTemplateId> = {
  amazon: "aws-s3",
  "amazon s3": "aws-s3",
  "amazon web services": "aws-s3",
  "amazon web services s3": "aws-s3",
  aws: "aws-s3",
  "aws s3": "aws-s3",
  b2: "backblaze-b2",
  backblaze: "backblaze-b2",
  "backblaze b2": "backblaze-b2",
  "backblaze b2 s3": "backblaze-b2",
  cloudflare: "cloudflare-r2",
  "cloudflare r2": "cloudflare-r2",
  custom: "custom",
  digitalocean: "digitalocean-spaces",
  "digitalocean spaces": "digitalocean-spaces",
  "digital ocean": "digitalocean-spaces",
  "digital ocean spaces": "digitalocean-spaces",
  minio: "minio",
  r2: "cloudflare-r2",
  spaces: "digitalocean-spaces",
  tigris: "tigris",
  wasabi: "wasabi",
};

export function inferProviderTemplateId(input: {
  provider?: string;
  endpoint?: string;
}): ProviderTemplateId | undefined {
  const provider = input.provider
    ? PROVIDER_NAME_ALIASES[normalizeProviderName(input.provider)]
    : undefined;
  if (provider) {
    return provider;
  }
  const hostname = endpointHostname(input.endpoint);
  if (!hostname) {
    return undefined;
  }
  if (isCloudflareR2Hostname(hostname)) {
    return "cloudflare-r2";
  }
  if (hostname === "fly.storage.tigris.dev" || hostname.endsWith(".storage.tigris.dev")) {
    return "tigris";
  }
  if (hostname.endsWith(".backblazeb2.com")) {
    return "backblaze-b2";
  }
  if (hostname.endsWith(".wasabisys.com")) {
    return "wasabi";
  }
  if (hostname.endsWith(".digitaloceanspaces.com")) {
    return "digitalocean-spaces";
  }
  if (hostname === "s3.amazonaws.com" || hostname.endsWith(".amazonaws.com")) {
    return "aws-s3";
  }
  return undefined;
}

export function isCloudflareR2Endpoint(endpoint: string | undefined): boolean {
  const hostname = endpointHostname(endpoint);
  return hostname ? isCloudflareR2Hostname(hostname) : false;
}

function isCloudflareR2Hostname(hostname: string): boolean {
  return (
    hostname === "r2.cloudflarestorage.com" ||
    hostname.endsWith(".r2.cloudflarestorage.com") ||
    hostname === "r2.dev" ||
    hostname.endsWith(".r2.dev")
  );
}

function endpointHostname(endpoint: string | undefined): string | undefined {
  const value = endpoint?.trim();
  if (!value) {
    return undefined;
  }
  for (const candidate of [value, `https://${value}`]) {
    try {
      return new URL(candidate).hostname.toLowerCase();
    } catch {
      // Try the next normalized shape.
    }
  }
  return undefined;
}

function normalizeProviderName(provider: string): string {
  return provider.trim().toLowerCase().replace(/[_-]+/gu, " ").replace(/\s+/gu, " ");
}
