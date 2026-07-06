import { beforeEach, describe, expect, it } from "vitest";
import {
  createAdapter,
  previewCodecMock,
  resetS3AdapterTestHarnessMocks,
} from "./s3AdapterTestHarness.js";
import { mockPreviewObject } from "./s3AdapterPreviewTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter preview text encoding", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("uses declared preview charsets before byte detection", async () => {
    const adapter = await createAdapter();
    const bytes = Buffer.from([0x63, 0x61, 0x66, 0xe9]);
    mockPreviewObject("text/plain; charset=ISO-8859-1", bytes);
    previewCodecMock.detect.mockImplementation(() => "utf8");
    previewCodecMock.decode.mockImplementation((input: Buffer, encoding: string) => {
      expect(input).toEqual(bytes);
      return encoding === "iso-8859-1" ? "café" : "wrong encoding";
    });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "latin1.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "café",
      }),
    );
    expect(previewCodecMock.decode).toHaveBeenCalledWith(bytes, "iso-8859-1");
    expect(previewCodecMock.detect).not.toHaveBeenCalled();
  });

  it("falls back to byte-detected preview encodings when declared charsets fail", async () => {
    const adapter = await createAdapter();
    const bytes = Buffer.from([0x63, 0x61, 0x66, 0xe9]);
    mockPreviewObject("text/plain; charset=x-unsupported", bytes);
    previewCodecMock.detect.mockImplementation(() => "windows-1252");
    previewCodecMock.decode.mockImplementation((input: Buffer, encoding: string) => {
      expect(input).toEqual(bytes);
      if (encoding === "x-unsupported") {
        throw new Error("unsupported charset");
      }
      return encoding === "windows-1252" ? "café" : "wrong encoding";
    });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "detected.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "café",
      }),
    );
    expect(previewCodecMock.decode).toHaveBeenCalledWith(bytes, "x-unsupported");
    expect(previewCodecMock.decode).toHaveBeenCalledWith(bytes, "windows-1252");
  });

  it("falls back to UTF-8 when byte-detected preview decoding fails", async () => {
    const adapter = await createAdapter();
    const bytes = Buffer.from("detected decode fallback");
    mockPreviewObject("text/plain", bytes);
    previewCodecMock.detect.mockImplementation(() => "windows-1252");
    previewCodecMock.decode.mockImplementation((input: Buffer, encoding: string) => {
      expect(input).toEqual(bytes);
      if (encoding === "windows-1252") {
        throw new Error("detected decode failed");
      }
      return "detected decode fallback";
    });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "detected-decode-failure.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "detected decode fallback",
      }),
    );
    expect(previewCodecMock.decode).toHaveBeenNthCalledWith(1, bytes, "windows-1252");
    expect(previewCodecMock.decode).toHaveBeenNthCalledWith(2, bytes, "utf8");
  });
});
