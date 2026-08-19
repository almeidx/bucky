import { beforeEach, describe, expect, it, vi } from "vitest";
import { decodePreviewText } from "./s3PreviewTextDecoding.js";

const { decodeMock, detectMock } = vi.hoisted(() => ({
  decodeMock: vi.fn<(bytes: Buffer, encoding: string) => string>(),
  detectMock: vi.fn<(bytes: Buffer) => unknown>(),
}));

vi.mock("chardet", () => ({ detect: detectMock }));
vi.mock("iconv-lite", () => ({ decode: decodeMock }));

const overlongEncoding = "x-".padEnd(65, "a");

describe("decodePreviewText encoding guards", () => {
  beforeEach(() => {
    decodeMock.mockReset();
    detectMock.mockReset();
    decodeMock.mockImplementation((bytes, encoding) => bytes.toString(encoding as BufferEncoding));
  });

  it.each([
    {
      label: "control characters in detected labels",
      detected: () => "utf-8\u0000",
      contentType: "text/plain",
      text: "plain text",
    },
    {
      label: "throwing detectors",
      detected: () => {
        throw new Error("detector failed");
      },
      contentType: "text/plain",
      text: "fallback text",
    },
    {
      label: "non-string detector results",
      detected: () => 1252,
      contentType: "text/plain",
      text: "numeric detector result",
    },
    {
      label: "overlong declared charsets",
      detected: () => undefined,
      contentType: `text/plain; charset=${overlongEncoding}`,
      text: "declared fallback",
    },
    {
      label: "overlong detected labels",
      detected: () => overlongEncoding,
      contentType: "text/plain",
      text: "detected fallback",
    },
  ])("ignores $label and decodes as UTF-8", ({ detected, contentType, text }) => {
    const bytes = Buffer.from(text);
    detectMock.mockImplementation(detected);

    expect(decodePreviewText(bytes, contentType)).toBe(text);
    expect(decodeMock).toHaveBeenCalledOnce();
    expect(decodeMock).toHaveBeenCalledWith(bytes, "utf8");
  });
});
