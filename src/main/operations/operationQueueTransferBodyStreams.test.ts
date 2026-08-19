import { buffer } from "node:stream/consumers";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { bodyToReadable, progressTransform } from "./operationQueueTransferBodyStreams.js";

describe("operation queue transfer body streams", () => {
  it.each([
    ["Buffer", Buffer.from("buffer")],
    ["Uint8Array", new Uint8Array(Buffer.from("uint8"))],
    ["ArrayBuffer", Uint8Array.from(Buffer.from("array")).buffer],
    ["DataView", new DataView(Uint8Array.from(Buffer.from("view")).buffer)],
    ["string", "string"],
    ["Node stream", Readable.from(["node"])],
    ["Web stream", webStreamFrom("web")],
    ["Blob-like stream", { stream: () => webStreamFrom("blob") }],
    ["sync iterable", [Buffer.from("sync")]],
  ])("converts %s bodies into readable streams", async (_label, body) => {
    await expect(readBody(body)).resolves.toBe(
      body instanceof DataView ? "view" : expectedBodyText(body),
    );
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

  it("rejects unsupported provider bodies", async () => {
    await expect(bodyToReadable({})).rejects.toThrow("readable object body");
  });

  it("tracks transformed byte progress and rejects unsupported chunks", async () => {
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

    await expect(buffer(Readable.from([{}]).pipe(progressTransform(onProgress)))).rejects.toThrow(
      "unsupported object body chunk",
    );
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

function expectedBodyText(body: unknown): string {
  if (typeof body === "string") {
    return body;
  }
  if (Array.isArray(body)) {
    return Buffer.concat(body).toString("utf8");
  }
  if (body instanceof Readable) {
    return "node";
  }
  if (isReadableStream(body)) {
    return "web";
  }
  if (isBlobLike(body)) {
    return "blob";
  }
  if (body instanceof ArrayBuffer) {
    return Buffer.from(body).toString("utf8");
  }
  if (ArrayBuffer.isView(body)) {
    return Buffer.from(body.buffer, body.byteOffset, body.byteLength).toString("utf8");
  }
  throw new Error("Unexpected body fixture.");
}

function isReadableStream(value: unknown): value is ReadableStream<Uint8Array> {
  return Boolean(
    value &&
    typeof value === "object" &&
    typeof (value as { getReader?: unknown }).getReader === "function",
  );
}

function isBlobLike(value: unknown): value is { stream: () => ReadableStream<Uint8Array> } {
  return Boolean(
    value &&
    typeof value === "object" &&
    typeof (value as { stream?: unknown }).stream === "function",
  );
}
