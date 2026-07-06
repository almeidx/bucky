import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import {
  createAdapter,
  previewCodecMock,
  resetS3AdapterTestHarnessMocks,
} from "./s3AdapterTestHarness.js";
import { mockPreviewObject } from "./s3AdapterPreviewTestHarness.js";

describe("S3Adapter preview text encoding fallbacks", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("ignores malformed byte-detected preview encodings", async () => {
    const adapter = await createAdapter();
    const bytes = Buffer.from("plain text");
    mockPreviewObject("text/plain", bytes);
    previewCodecMock.detect.mockImplementation(() => "utf-8\u0000");

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "malformed-detected-encoding.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "plain text",
      }),
    );
    expect(previewCodecMock.decode).toHaveBeenCalledOnce();
    expect(previewCodecMock.decode).toHaveBeenCalledWith(bytes, "utf8");
  });

  it("falls back to UTF-8 when preview encoding detection fails", async () => {
    const adapter = await createAdapter();
    const bytes = Buffer.from("fallback text");
    mockPreviewObject("text/plain", bytes);
    previewCodecMock.detect.mockImplementation(() => {
      throw new Error("detector failed");
    });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "detector-error.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "fallback text",
      }),
    );
    expect(previewCodecMock.decode).toHaveBeenCalledOnce();
    expect(previewCodecMock.decode).toHaveBeenCalledWith(bytes, "utf8");
  });

  it("ignores non-string byte-detected preview encodings", async () => {
    const adapter = await createAdapter();
    const bytes = Buffer.from("numeric detector result");
    mockPreviewObject("text/plain", bytes);
    previewCodecMock.detect.mockImplementation(() => 1252);

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "numeric-detected-encoding.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "numeric detector result",
      }),
    );
    expect(previewCodecMock.decode).toHaveBeenCalledOnce();
    expect(previewCodecMock.decode).toHaveBeenCalledWith(bytes, "utf8");
  });

  it("ignores overlong preview encoding labels", async () => {
    const adapter = await createAdapter();
    const declaredBytes = Buffer.from("declared fallback");
    const detectedBytes = Buffer.from("detected fallback");
    const longEncoding = "x-".padEnd(65, "a");
    mockPreviewObject(`text/plain; charset=${longEncoding}`, declaredBytes);
    mockPreviewObject("text/plain", detectedBytes);
    previewCodecMock.detect
      .mockImplementationOnce(() => undefined)
      .mockImplementationOnce(() => longEncoding);

    const declaredPreview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "overlong-declared-encoding.txt",
    });
    const detectedPreview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "overlong-detected-encoding.txt",
    });

    expect(declaredPreview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "declared fallback",
      }),
    );
    expect(detectedPreview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "detected fallback",
      }),
    );
    expect(previewCodecMock.decode).toHaveBeenCalledTimes(2);
    expect(previewCodecMock.decode).toHaveBeenNthCalledWith(1, declaredBytes, "utf8");
    expect(previewCodecMock.decode).toHaveBeenNthCalledWith(2, detectedBytes, "utf8");
  });
});
