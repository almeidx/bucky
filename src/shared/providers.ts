import type { ProviderTemplate } from "./types.js";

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
