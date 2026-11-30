import { Readable } from "node:stream";
import { buffer } from "node:stream/consumers";
import { describe, expect, it, vi } from "vitest";
import { bodyToReadable, progressTransform } from "./operationQueueTransferBodyStreams.js";

describe("operation queue transfer body streams", () => {
	it.each([
		["Buffer", Buffer.from("buffer"), "buffer"],
		["Uint8Array", new Uint8Array(Buffer.from("uint8")), "uint8"],
		["ArrayBuffer", Uint8Array.from(Buffer.from("array")).buffer, "array"],
		["DataView", new DataView(Uint8Array.from(Buffer.from("view")).buffer), "view"],
		["string", "string", "string"],
		["Node stream", Readable.from(["node"]), "node"],
		["Web stream", webStreamFrom("web"), "web"],
		["Blob-like stream", { stream: () => webStreamFrom("blob") }, "blob"],
		["sync iterable", [Buffer.from("sync")], "sync"],
	])("converts %s bodies into readable streams", async (_label, body, expected) => {
		await expect(readBody(body)).resolves.toBe(expected);
	});

	it.each([
		["async", callableAsyncIterableBody()],
		["sync", callableSyncIterableBody()],
	])("converts callable %s iterable bodies into readable streams", async (_label, body) => {
		await expect(readBody(body)).resolves.toBe("hello");
	});

	it("converts async iterable bodies into readable streams", async () => {
		async function* chunks(): AsyncIterable<Buffer> {
			yield Buffer.from("async");
		}

		await expect(readBody(chunks())).resolves.toBe("async");
	});

	it("tracks transformed byte progress across chunk types", async () => {
		const onProgress = vi.fn<(bytes: number) => void>();
		const transformed = await buffer(
			Readable.from([
				Buffer.from("a"),
				"bc",
				new Uint8Array(Buffer.from("d")),
				Uint8Array.from(Buffer.from("e")).buffer,
				new DataView(Uint8Array.from(Buffer.from("fg")).buffer),
			]).pipe(progressTransform(onProgress)),
		);

		expect(transformed.toString("utf8")).toBe("abcdefg");
		expect(onProgress.mock.calls.map((call) => call[0])).toEqual([1, 2, 1, 1, 2]);
	});
});

async function readBody(body: unknown): Promise<string> {
	return (await buffer(await bodyToReadable(body))).toString("utf8");
}

function callableAsyncIterableBody(): unknown {
	return Object.assign(
		function callableAsyncIterableBody() {
			return undefined;
		},
		{
			async *[Symbol.asyncIterator]() {
				yield Buffer.from("he");
				yield Buffer.from("llo");
			},
		},
	);
}

function callableSyncIterableBody(): unknown {
	return Object.assign(
		function callableSyncIterableBody() {
			return undefined;
		},
		{
			*[Symbol.iterator]() {
				yield Buffer.from("he");
				yield "llo";
			},
		},
	);
}

function webStreamFrom(text: string): ReadableStream<Uint8Array> {
	return new ReadableStream({
		start(controller) {
			controller.enqueue(new TextEncoder().encode(text));
			controller.close();
		},
	});
}
