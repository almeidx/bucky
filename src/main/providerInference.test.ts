import { describe, expect, it } from "vitest";
import { inferProviderTemplateId, isCloudflareR2Endpoint } from "./providerInference.js";

describe("provider inference", () => {
	it("infers provider templates from import provider names and endpoints", () => {
		expect(inferProviderTemplateId({ provider: "Cloudflare" })).toBe("cloudflare-r2");
		expect(inferProviderTemplateId({ provider: "Minio" })).toBe("minio");
		expect(inferProviderTemplateId({ provider: "Digital_Ocean Spaces" })).toBe("digitalocean-spaces");
		expect(inferProviderTemplateId({ endpoint: "https://account.eu.r2.cloudflarestorage.com" })).toBe("cloudflare-r2");
		expect(inferProviderTemplateId({ endpoint: "bucket.account.r2.dev" })).toBe("cloudflare-r2");
		expect(inferProviderTemplateId({ endpoint: "https://objects.example.test" })).toBeUndefined();
		expect(isCloudflareR2Endpoint("https://account.r2.cloudflarestorage.com")).toBe(true);
		expect(isCloudflareR2Endpoint("https://objects.example.test")).toBe(false);
	});

	it("infers non-R2 provider templates from known endpoint hosts", () => {
		expect(inferProviderTemplateId({ provider: "Backblaze B2 S3" })).toBe("backblaze-b2");
		expect(inferProviderTemplateId({ endpoint: "https://fly.storage.tigris.dev" })).toBe("tigris");
		expect(inferProviderTemplateId({ endpoint: "https://s3.us-west-004.backblazeb2.com" })).toBe("backblaze-b2");
		expect(inferProviderTemplateId({ endpoint: "https://s3.eu-central-1.wasabisys.com" })).toBe("wasabi");
		expect(inferProviderTemplateId({ endpoint: "https://nyc3.digitaloceanspaces.com" })).toBe("digitalocean-spaces");
		expect(inferProviderTemplateId({ endpoint: "https://s3.amazonaws.com" })).toBe("aws-s3");
		expect(inferProviderTemplateId({ endpoint: "https://s3.eu-west-1.amazonaws.com" })).toBe("aws-s3");
		expect(inferProviderTemplateId({ endpoint: " " })).toBeUndefined();
		expect(inferProviderTemplateId({ endpoint: "::::" })).toBeUndefined();
		expect(isCloudflareR2Endpoint(" ")).toBe(false);
	});
});
