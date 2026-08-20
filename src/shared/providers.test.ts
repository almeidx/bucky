import { describe, expect, it } from "vitest";
import { inferProviderTemplateId, isCloudflareR2Endpoint } from "./providerInference.js";
import {
  CUSTOM_PROVIDER_TEMPLATE,
  PROVIDER_TEMPLATES,
  getProviderTemplate,
} from "./providerTemplates.js";
import type { ProviderTemplateId } from "./types.js";

describe("provider templates", () => {
  it("contains every MVP S3-compatible provider template", () => {
    const expectedIds = [
      "aws-s3",
      "cloudflare-r2",
      "minio",
      "backblaze-b2",
      "wasabi",
      "digitalocean-spaces",
      "tigris",
      "custom",
    ] satisfies ProviderTemplateId[];

    expect(PROVIDER_TEMPLATES.map((template) => template.id)).toEqual(expectedIds);
    expect(new Set(PROVIDER_TEMPLATES.map((template) => template.id)).size).toBe(
      expectedIds.length,
    );
  });

  it("keeps provider-specific region and addressing hints aligned with the spec", () => {
    expect(getProviderTemplate("aws-s3")).toEqual(
      expect.objectContaining({ addressingHint: "virtual", regionHint: "us-east-1" }),
    );
    expect(getProviderTemplate("cloudflare-r2")).toEqual(
      expect.objectContaining({ addressingHint: "path", regionHint: "auto" }),
    );
    expect(getProviderTemplate("minio")).toEqual(
      expect.objectContaining({ addressingHint: "path", regionHint: "us-east-1" }),
    );
    expect(getProviderTemplate("digitalocean-spaces")).toEqual(
      expect.objectContaining({ addressingHint: "virtual", regionHint: "nyc3" }),
    );
    expect(getProviderTemplate("tigris")).toEqual(
      expect.objectContaining({ addressingHint: "virtual", regionHint: "auto" }),
    );
  });

  it("falls back to the custom provider without depending on template order", () => {
    expect(getProviderTemplate("unknown-provider")).toBe(CUSTOM_PROVIDER_TEMPLATE);
    expect(CUSTOM_PROVIDER_TEMPLATE).toEqual(
      expect.objectContaining({
        id: "custom",
        addressingHint: "path",
        endpointHint: "https://s3.example.com",
      }),
    );
  });

  it("infers provider templates from import provider names and endpoints", () => {
    expect(inferProviderTemplateId({ provider: "Cloudflare" })).toBe("cloudflare-r2");
    expect(inferProviderTemplateId({ provider: "Minio" })).toBe("minio");
    expect(inferProviderTemplateId({ provider: "Digital_Ocean Spaces" })).toBe(
      "digitalocean-spaces",
    );
    expect(
      inferProviderTemplateId({ endpoint: "https://account.eu.r2.cloudflarestorage.com" }),
    ).toBe("cloudflare-r2");
    expect(inferProviderTemplateId({ endpoint: "bucket.account.r2.dev" })).toBe("cloudflare-r2");
    expect(inferProviderTemplateId({ endpoint: "https://objects.example.test" })).toBeUndefined();
    expect(isCloudflareR2Endpoint("https://account.r2.cloudflarestorage.com")).toBe(true);
    expect(isCloudflareR2Endpoint("https://objects.example.test")).toBe(false);
  });

  it("infers non-R2 provider templates from known endpoint hosts", () => {
    expect(inferProviderTemplateId({ provider: "Backblaze B2 S3" })).toBe("backblaze-b2");
    expect(inferProviderTemplateId({ endpoint: "https://fly.storage.tigris.dev" })).toBe("tigris");
    expect(inferProviderTemplateId({ endpoint: "https://s3.us-west-004.backblazeb2.com" })).toBe(
      "backblaze-b2",
    );
    expect(inferProviderTemplateId({ endpoint: "https://s3.eu-central-1.wasabisys.com" })).toBe(
      "wasabi",
    );
    expect(inferProviderTemplateId({ endpoint: "https://nyc3.digitaloceanspaces.com" })).toBe(
      "digitalocean-spaces",
    );
    expect(inferProviderTemplateId({ endpoint: "https://s3.amazonaws.com" })).toBe("aws-s3");
    expect(inferProviderTemplateId({ endpoint: "https://s3.eu-west-1.amazonaws.com" })).toBe(
      "aws-s3",
    );
    expect(inferProviderTemplateId({ endpoint: " " })).toBeUndefined();
    expect(inferProviderTemplateId({ endpoint: "::::" })).toBeUndefined();
    expect(isCloudflareR2Endpoint(" ")).toBe(false);
  });
});
