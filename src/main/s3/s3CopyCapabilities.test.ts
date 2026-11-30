import { S3Client } from "@aws-sdk/client-s3";
import { describe, expect, it } from "vitest";
import {
	copyObjectTaggingDirective,
	ensureObjectTaggingSupported,
	providerCapabilitiesFor,
	providerCapabilitiesForClient,
} from "./s3CopyCapabilities.js";

describe("s3CopyCapabilities", () => {
	it("derives provider capabilities for default and Cloudflare R2 endpoints", () => {
		expect(providerCapabilitiesFor({ provider: "custom", endpoint: "https://s3.example.test" })).toEqual({
			conditionalMultipartCopy: false,
			conditionalSourceDelete: false,
			copyObjectTaggingDirective: true,
			copyObjectTaggingFallback: true,
			objectTagging: true,
			serverSideCopy: true,
			singleCopyObject: true,
		});
		expect(
			providerCapabilitiesFor({
				provider: "custom",
				endpoint: "https://account.r2.cloudflarestorage.com",
			}),
		).toEqual({
			conditionalMultipartCopy: false,
			conditionalSourceDelete: false,
			copyObjectTaggingDirective: false,
			copyObjectTaggingFallback: true,
			objectTagging: false,
			serverSideCopy: false,
			singleCopyObject: false,
		});
	});

	it.each(["http://127.0.0.1:9000", "https://objects.example.test"])(
		"disables AWS conditional operations for an SDK endpoint override %s",
		async (endpoint) => {
			const connection = { provider: "aws-s3" as const, endpoint: "https://s3.amazonaws.com" };
			const client = new S3Client({ region: "us-east-1", endpoint });
			try {
				expect(await providerCapabilitiesForClient(connection, client)).toEqual(
					expect.objectContaining({
						conditionalSourceDelete: false,
						conditionalMultipartCopy: false,
					}),
				);
			} finally {
				client.destroy();
			}
		},
	);

	it("checks an ambient SDK endpoint before its first request", async () => {
		const client = new S3Client({ region: "us-east-1" });
		client.config.serviceConfiguredEndpoint = async () => "https://account.r2.cloudflarestorage.com";
		try {
			expect(
				await providerCapabilitiesForClient({ provider: "aws-s3", endpoint: "https://s3.amazonaws.com" }, client),
			).toEqual(
				expect.objectContaining({
					conditionalSourceDelete: false,
					conditionalMultipartCopy: false,
					serverSideCopy: false,
				}),
			);
		} finally {
			client.destroy();
		}
	});

	it("builds tag-copy directives and rejects unsupported object tagging", () => {
		expect(
			copyObjectTaggingDirective(providerCapabilitiesFor({ provider: "aws-s3", endpoint: "https://s3.amazonaws.com" })),
		).toEqual({ TaggingDirective: "COPY" });
		expect(
			copyObjectTaggingDirective(
				providerCapabilitiesFor({
					provider: "cloudflare-r2",
					endpoint: "https://account.r2.cloudflarestorage.com",
				}),
			),
		).toEqual({});
		expect(() =>
			ensureObjectTaggingSupported({
				provider: "cloudflare-r2",
				endpoint: "https://account.r2.cloudflarestorage.com",
			}),
		).toThrow("Object tags are not supported by this provider.");
	});
});
