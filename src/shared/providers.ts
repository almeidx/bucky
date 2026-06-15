import type { ProviderTemplate, ProviderTemplateId } from "./types.js";

export const CUSTOM_PROVIDER_TEMPLATE: ProviderTemplate = {
  id: "custom",
  name: "Custom S3-compatible",
  endpointHint: "https://s3.example.com",
  regionHint: "us-east-1",
  addressingHint: "path",
  notes: "Use for endpoints that do not match a built-in provider profile.",
};

export const PROVIDER_TEMPLATES: ProviderTemplate[] = [
  {
    id: "aws-s3",
    name: "AWS S3",
    endpointHint: "https://s3.amazonaws.com",
    regionHint: "us-east-1",
    addressingHint: "virtual",
    notes:
      "AWS uses virtual-hosted addressing by default and may redirect buckets to their real region.",
  },
  {
    id: "cloudflare-r2",
    name: "Cloudflare R2",
    endpointHint: "https://<account-id>.r2.cloudflarestorage.com",
    regionHint: "auto",
    addressingHint: "path",
    notes: "R2 signs with region auto and the account endpoint; path-style is the safest default.",
  },
  {
    id: "minio",
    name: "MinIO / custom",
    endpointHint: "https://minio.example.local",
    regionHint: "us-east-1",
    addressingHint: "path",
    notes: "MinIO commonly uses path-style addressing, custom CAs, or explicit http endpoints.",
  },
  {
    id: "backblaze-b2",
    name: "Backblaze B2 S3",
    endpointHint: "https://s3.<region>.backblazeb2.com",
    regionHint: "us-west-004",
    addressingHint: "virtual",
    notes: "Application-key scoping can make ListBuckets incomplete; manual pins are expected.",
  },
  {
    id: "wasabi",
    name: "Wasabi",
    endpointHint: "https://s3.<region>.wasabisys.com",
    regionHint: "us-east-1",
    addressingHint: "virtual",
    notes: "Wasabi uses region-specific endpoints and supports ordinary SigV4 S3 operations.",
  },
  {
    id: "digitalocean-spaces",
    name: "DigitalOcean Spaces",
    endpointHint: "https://<region>.digitaloceanspaces.com",
    regionHint: "nyc3",
    addressingHint: "virtual",
    notes: "Spaces uses region-specific endpoints with virtual-hosted buckets.",
  },
  {
    id: "tigris",
    name: "Tigris",
    endpointHint: "https://fly.storage.tigris.dev",
    regionHint: "auto",
    addressingHint: "virtual",
    notes: "Tigris is S3-compatible and works best with its provider endpoint hints.",
  },
  CUSTOM_PROVIDER_TEMPLATE,
];

export function getProviderTemplate(id: string): ProviderTemplate {
  return PROVIDER_TEMPLATES.find((template) => template.id === id) ?? CUSTOM_PROVIDER_TEMPLATE;
}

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
