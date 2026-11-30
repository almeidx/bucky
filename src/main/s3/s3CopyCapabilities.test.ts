import { S3Client } from "@aws-sdk/client-s3";
import { describe, expect, it } from "vitest";
import { providerCapabilitiesForClient } from "./s3CopyCapabilities.js";

// The adapter tests run against a mocked SDK client; these cover the endpoint a real client resolves.
describe("s3CopyCapabilities", () => {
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
});
