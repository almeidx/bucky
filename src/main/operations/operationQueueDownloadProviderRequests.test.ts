import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { S3Client } from "@aws-sdk/client-s3";
import type { NodeHttpHandler } from "@smithy/node-http-handler";
import { describe, expect, it } from "vitest";
import type { ConnectionId, DownloadRequest } from "../../shared/types.js";
import { buildDownloadGetCommand, buildDownloadHeadCommand } from "./operationQueueDownloadProviderRequests.js";

const connectionId = "conn" as ConnectionId;

// Sent through a real SDK client: the mocked clients of the queue tests cannot show what reaches the wire.
describe("operationQueueDownloadProviderRequests", () => {
	const payload = Buffer.from("hello world");
	const compositeSha256 = createHash("sha256")
		.update(createHash("sha256").update(payload.subarray(0, 5)).digest())
		.update(createHash("sha256").update(payload.subarray(5)).digest())
		.digest("base64");

	const checksumResponses: {
		name: string;
		bytesDone: number;
		headers: Record<string, string>;
	}[] = [
		{
			name: "canonical composite checksum",
			bytesDone: 0,
			headers: {
				"x-amz-checksum-type": "COMPOSITE",
				"x-amz-checksum-sha256": `${compositeSha256}-2`,
			},
		},
		{
			name: "composite checksum without a part-count suffix",
			bytesDone: 0,
			headers: {
				"x-amz-checksum-type": "COMPOSITE",
				"x-amz-checksum-sha256": compositeSha256,
			},
		},
		{
			name: "unsupported full-object checksum",
			bytesDone: 0,
			headers: {
				"x-amz-checksum-type": "FULL_OBJECT",
				"x-amz-checksum-sha512": createHash("sha512").update(payload).digest("base64"),
			},
		},
		{
			name: "range response carrying a whole-object checksum",
			bytesDone: 5,
			headers: {
				"x-amz-checksum-type": "FULL_OBJECT",
				"x-amz-checksum-sha256": createHash("sha256").update(payload).digest("base64"),
			},
		},
	];

	it.each(checksumResponses)("leaves $name verification to the completed file", async ({ bytesDone, headers }) => {
		const requests: { method: string; headers: Record<string, string> }[] = [];
		const body = payload.subarray(bytesDone);
		const client = new S3Client({
			region: "us-east-1",
			credentials: { accessKeyId: "fixture", secretAccessKey: "fixture" },
			responseChecksumValidation: "WHEN_SUPPORTED",
			requestHandler: {
				handle: async (request: Parameters<NodeHttpHandler["handle"]>[0]) => {
					requests.push({ method: request.method, headers: request.headers });
					const isHead = request.method === "HEAD";
					return {
						response: {
							statusCode: !isHead && bytesDone > 0 ? 206 : 200,
							headers: isHead
								? { "content-length": String(payload.length) }
								: { "content-length": String(body.length), ...headers },
							body: Readable.from(isHead ? [] : [body]),
						},
					};
				},
			},
		});

		try {
			const response = await client.send(
				buildDownloadGetCommand(makeRequest(), "folder/file.txt", bytesDone, '"etag"'),
			);
			await expect(response.Body?.transformToString()).resolves.toBe(body.toString());
			expect(requests[0]?.headers["x-amz-checksum-mode"]).toBeUndefined();
			expect(requests[0]?.headers.range).toBe(bytesDone > 0 ? `bytes=${bytesDone}-` : undefined);
			expect(requests[0]?.headers["if-match"]).toBe(bytesDone > 0 ? '"etag"' : undefined);

			await client.send(buildDownloadHeadCommand(makeRequest(), "folder/file.txt"));
			expect(requests[1]?.headers["x-amz-checksum-mode"]).toBe("ENABLED");
		} finally {
			client.destroy();
		}
	});
});

function makeRequest(): DownloadRequest {
	return {
		bucket: "bucket",
		conflictPolicy: "overwrite",
		connectionId,
		destination: "/tmp/download",
		destinationKind: "directory",
		keys: ["folder/file.txt"],
		prefixes: [],
	};
}
