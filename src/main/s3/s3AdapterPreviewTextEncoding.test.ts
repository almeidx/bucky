import { beforeEach, describe, expect, it, vi } from "vitest";
import { decodePreviewText } from "./s3PreviewTextDecoding.js";

const codecMock = vi.hoisted(() => ({
  detect: vi.fn<(bytes: Buffer) => unknown>(),
  decode: vi.fn<(bytes: Buffer, encoding: string) => string>(),
}));

vi.mock("chardet", () => ({ detect: codecMock.detect }));
vi.mock("iconv-lite", () => ({ decode: codecMock.decode }));

const LATIN1_BYTES = Buffer.from([0x63, 0x61, 0x66, 0xe9]);

describe("preview text decoding", () => {
  beforeEach(() => {
    codecMock.detect.mockReset();
    codecMock.decode.mockReset();
  });

  it("uses declared preview charsets before byte detection", () => {
    codecMock.detect.mockReturnValue("utf8");
    codecMock.decode.mockImplementation((bytes, encoding) => {
      expect(bytes).toEqual(LATIN1_BYTES);
      return encoding === "iso-8859-1" ? "café" : "wrong encoding";
    });

    expect(decodePreviewText(LATIN1_BYTES, "text/plain; charset=ISO-8859-1")).toBe("café");
    expect(codecMock.detect).not.toHaveBeenCalled();
  });

  it("falls back to byte-detected preview encodings when declared charsets fail", () => {
    codecMock.detect.mockReturnValue("windows-1252");
    codecMock.decode.mockImplementation((bytes, encoding) => {
      expect(bytes).toEqual(LATIN1_BYTES);
      if (encoding === "x-unsupported") {
        throw new Error("unsupported charset");
      }
      return encoding === "windows-1252" ? "café" : "wrong encoding";
    });

    expect(decodePreviewText(LATIN1_BYTES, "text/plain; charset=x-unsupported")).toBe("café");
    expect(codecMock.detect).toHaveBeenCalledWith(LATIN1_BYTES);
  });

  it("falls back to UTF-8 when byte-detected preview decoding fails", () => {
    const bytes = Buffer.from("detected decode fallback");
    codecMock.detect.mockReturnValue("windows-1252");
    codecMock.decode.mockImplementation((input, encoding) => {
      expect(input).toEqual(bytes);
      if (encoding === "windows-1252") {
        throw new Error("detected decode failed");
      }
      return "detected decode fallback";
    });

    expect(decodePreviewText(bytes, "text/plain")).toBe("detected decode fallback");
    expect(codecMock.decode).toHaveBeenLastCalledWith(bytes, "utf8");
  });
});
