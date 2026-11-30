import { describe, expect, it } from "vitest";
import {
	gifHeader,
	jpegHeader,
	jpegHeaderWithMetadataSegment,
	jpegHeaderWithPaddingBytes,
	jpegHeaderWithRestartMarker,
	jpegScanStartHeader,
	malformedJpegSegmentHeader,
	malformedWebpSignature,
	pngHeader,
	shortJpegStartOfFrameHeader,
	truncatedJpegSegmentHeader,
	webpHeader,
	webpLosslessHeader,
	webpLossyHeader,
} from "./s3AdapterPreviewImageFixtures.js";
import { genericBinaryImagePreviewInfo, imagePreviewInfo, previewResultFromBytes } from "./s3PreviewContent.js";

function unknownWebpChunkHeader(): Buffer {
	const header = webpHeader(48, 32);
	header.write("VP8Z", 12, "ascii");
	return header;
}

function weakGifPrefix(): Buffer {
	const bytes = Buffer.alloc(10);
	bytes.write("GIFxxx", 0, "ascii");
	bytes.writeUInt16LE(32, 6);
	bytes.writeUInt16LE(24, 8);
	return bytes;
}

describe("s3PreviewContent image detection", () => {
	it.each([
		{
			label: "PNG payloads from the byte signature",
			bytes: pngHeader(640, 480),
			expected: { width: 640, height: 480, mediaType: "image/png" },
		},
		{
			label: "GIF payloads from the byte signature",
			bytes: gifHeader(320, 240),
			expected: { width: 320, height: 240, mediaType: "image/gif" },
		},
		{
			label: "JPEG payloads from start-of-frame markers",
			bytes: jpegHeader(1024, 768),
			expected: { width: 1024, height: 768, mediaType: "image/jpeg" },
		},
		{
			label: "WebP payloads from VP8X headers",
			bytes: webpHeader(800, 600),
			expected: { width: 800, height: 600, mediaType: "image/webp" },
		},
	])("classifies generic $label", ({ bytes, expected }) => {
		expect(genericBinaryImagePreviewInfo(bytes, "application/octet-stream")).toEqual(expected);
	});

	it("does not classify non-generic or malformed payloads as generic images", () => {
		expect(genericBinaryImagePreviewInfo(pngHeader(24, 24), "image/png")).toBeUndefined();
		expect(genericBinaryImagePreviewInfo(Buffer.from("not-an-image"), "application/octet-stream")).toBeUndefined();
		expect(genericBinaryImagePreviewInfo(weakGifPrefix(), "application/octet-stream")).toBeUndefined();
	});

	it.each([
		{
			label: "GIF headers",
			bytes: gifHeader(48, 32),
			contentType: "image/gif",
			key: "image.gif",
			expected: { width: 48, height: 32, mediaType: "image/gif" },
		},
		{
			label: "JPEG headers",
			bytes: jpegHeader(48, 32),
			contentType: "image/jpeg",
			key: "image.jpg",
			expected: { width: 48, height: 32, mediaType: "image/jpeg" },
		},
		{
			label: "WebP VP8X headers",
			bytes: webpHeader(48, 32),
			contentType: "image/webp",
			key: "image.webp",
			expected: { width: 48, height: 32, mediaType: "image/webp" },
		},
		{
			label: "extensionless generic PNG payloads",
			bytes: pngHeader(48, 32),
			contentType: "application/octet-stream",
			key: "extensionless",
			expected: { width: 48, height: 32, mediaType: "image/png" },
		},
		{
			label: "byte signatures conflicting with the provider content type",
			bytes: jpegHeader(48, 32),
			contentType: "image/png",
			key: "extensionless",
			expected: { width: 48, height: 32, mediaType: "image/jpeg" },
		},
		{
			label: "JPEG dimensions after a bounded metadata segment",
			bytes: jpegHeaderWithMetadataSegment(72, 44),
			contentType: "image/jpeg",
			key: "metadata-first.jpg",
			expected: { width: 72, height: 44, mediaType: "image/jpeg" },
		},
		{
			label: "JPEG dimensions after a restart marker",
			bytes: jpegHeaderWithRestartMarker(96, 54),
			contentType: "image/jpeg",
			key: "restart-marker.jpg",
			expected: { width: 96, height: 54, mediaType: "image/jpeg" },
		},
		{
			label: "JPEG dimensions after padding bytes",
			bytes: jpegHeaderWithPaddingBytes(88, 50),
			contentType: "image/jpeg",
			key: "padded-marker.jpg",
			expected: { width: 88, height: 50, mediaType: "image/jpeg" },
		},
		{
			label: "lossy WebP headers",
			bytes: webpLossyHeader(64, 40),
			contentType: "image/webp",
			key: "lossy.webp",
			expected: { width: 64, height: 40, mediaType: "image/webp" },
		},
		{
			label: "lossless WebP headers",
			bytes: webpLosslessHeader(80, 48),
			contentType: "image/webp",
			key: "lossless.webp",
			expected: { width: 80, height: 48, mediaType: "image/webp" },
		},
	])("reads image dimensions from $label", ({ bytes, contentType, key, expected }) => {
		expect(imagePreviewInfo(bytes, contentType, key)).toEqual(expected);
	});

	it.each([
		{
			label: "SVG markup",
			bytes: Buffer.from("<svg></svg>"),
			contentType: "image/svg+xml",
			key: "image.svg",
		},
		{
			label: "payloads without any image signature",
			bytes: Buffer.from("not-an-image"),
			contentType: "image/png",
			key: "image.png",
		},
		{
			label: "malformed PNG signatures",
			bytes: Buffer.from("not-a-png"),
			contentType: "image/png",
			key: "bad-signature.png",
		},
		{
			label: "zero-width PNG headers",
			bytes: pngHeader(0, 24),
			contentType: "image/png",
			key: "image.png",
		},
		{
			label: "zero-width PNG headers with a non-zero height",
			bytes: pngHeader(0, 32),
			contentType: "image/png",
			key: "zero.png",
		},
		{
			label: "truncated GIF headers",
			bytes: Buffer.from("GIF"),
			contentType: "image/gif",
			key: "short.gif",
		},
		{
			label: "malformed JPEG signatures",
			bytes: Buffer.from("not-a-jpeg"),
			contentType: "image/jpeg",
			key: "bad-signature.jpg",
		},
		{
			label: "JPEG scan starts before a start-of-frame marker",
			bytes: jpegScanStartHeader(),
			contentType: "image/jpeg",
			key: "scan-stop.jpg",
		},
		{
			label: "truncated JPEG segments",
			bytes: truncatedJpegSegmentHeader(),
			contentType: "image/jpeg",
			key: "truncated-segment.jpg",
		},
		{
			label: "malformed JPEG segment lengths",
			bytes: malformedJpegSegmentHeader(),
			contentType: "image/jpeg",
			key: "bad-segment.jpg",
		},
		{
			label: "short JPEG start-of-frame segments",
			bytes: shortJpegStartOfFrameHeader(),
			contentType: "image/jpeg",
			key: "short-sof.jpg",
		},
		{
			label: "malformed WebP signatures",
			bytes: malformedWebpSignature(),
			contentType: "image/webp",
			key: "bad-signature.webp",
		},
		{
			label: "unknown WebP chunk types",
			bytes: unknownWebpChunkHeader(),
			contentType: "image/webp",
			key: "unknown.webp",
		},
	])("rejects $label", ({ bytes, contentType, key }) => {
		expect(imagePreviewInfo(bytes, contentType, key)).toBeUndefined();
	});
});

describe("s3PreviewContent text classification", () => {
	it.each([
		{ contentType: "text/plain", key: "report.json", kind: "json" },
		{ contentType: "application/octet-stream", key: "report.csv", kind: "csv" },
		{ contentType: "application/problem+json", key: "problem", kind: "json" },
		{ contentType: "text/csv; charset=utf-8", key: "spreadsheet", kind: "csv" },
		{ contentType: "text/plain", key: "events.log", kind: "log" },
		{ contentType: "APPLICATION/X-LOG", key: "events.txt", kind: "log" },
		{ contentType: "application/xml", key: "document", kind: "text" },
		{ contentType: "application/typescript", key: "script", kind: "text" },
		{ contentType: "application/javascript", key: "browser-code", kind: "text" },
		{ contentType: "application/x-sh", key: "script", kind: "text" },
		{ contentType: "application/sql", key: "query", kind: "text" },
	])("classifies $contentType at $key as $kind", ({ contentType, key, kind }) => {
		expect(previewResultFromBytes({ bytes: Buffer.from("x"), contentType, key }).kind).toBe(kind);
	});
});

describe("preview text document classification", () => {
	it.each([
		["application/x-yaml", "settings"],
		["application/toml", "settings"],
		["application/octet-stream", "README.md"],
		["application/octet-stream", "content/post.mdx"],
		["application/octet-stream", "profile.ini"],
		["application/octet-stream", "configs/.env"],
		[undefined, ".gitignore"],
		["application/octet-stream", "settings.cfg"],
		["application/octet-stream", "application.properties"],
		["application/octet-stream", "scripts/bootstrap.sh"],
		["application/octet-stream", "queries/list.sql"],
		[undefined, "Makefile"],
		[undefined, "containers/Dockerfile"],
		[undefined, "LICENSE"],
	])("treats %s content at %s as textual", (contentType, key) => {
		expect(previewResultFromBytes({ bytes: Buffer.from("x"), contentType, key }).kind).toBe("text");
	});
});
