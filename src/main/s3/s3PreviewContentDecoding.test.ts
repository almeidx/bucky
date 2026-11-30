import { beforeEach, describe, expect, it, vi } from "vitest";
import { previewResultFromBytes } from "./s3PreviewContent.js";

const codecMock = vi.hoisted(() => ({
	detect: vi.fn<(bytes: Buffer) => unknown>(),
	decode: vi.fn<(bytes: Buffer, encoding: string) => string>(),
}));

vi.mock("chardet", () => ({ detect: codecMock.detect }));
vi.mock("iconv-lite", () => ({ decode: codecMock.decode }));

function decodePreviewText(bytes: Buffer, contentType: string): string | undefined {
	return previewResultFromBytes({ bytes, contentType, key: "notes.txt" }).text;
}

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

const overlongEncoding = "x-".padEnd(65, "a");

describe("decodePreviewText encoding guards", () => {
	beforeEach(() => {
		codecMock.decode.mockReset();
		codecMock.detect.mockReset();
		codecMock.decode.mockImplementation((bytes, encoding) => bytes.toString(encoding as BufferEncoding));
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
		codecMock.detect.mockImplementation(detected);

		expect(decodePreviewText(bytes, contentType)).toBe(text);
		expect(codecMock.decode).toHaveBeenCalledOnce();
		expect(codecMock.decode).toHaveBeenCalledWith(bytes, "utf8");
	});
});
