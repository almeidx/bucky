import { Readable } from "node:stream";
import { awsMock } from "./s3AdapterTestHarness.js";

export { pngHeader } from "./s3AdapterPreviewImageFixtures.js";

export function mockPreviewObject(contentType: string | undefined, body: Buffer): void {
  awsMock.send
    .mockResolvedValueOnce({
      ContentLength: body.byteLength,
      ContentType: contentType,
      Metadata: {},
    })
    .mockResolvedValueOnce({})
    .mockResolvedValueOnce({
      Body: Readable.from([body]),
      ContentType: contentType,
    });
}

export function hangingPreviewReadable(): Readable {
  return new Readable({
    read() {
      // Keep the stream open until the preview timeout destroys it.
    },
  });
}
