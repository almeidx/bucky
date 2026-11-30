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
import { previewResultFromBytes } from "./s3PreviewContent.js";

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

function preview(bytes: Buffer, contentType: string, key: string) {
	return previewResultFromBytes({ bytes, contentType, key });
}

describe("s3PreviewContent image detection", () => {
	it.each([
		{ label: "PNG headers", header: pngHeader, contentType: "image/png", key: "image.png", mediaType: "image/png" },
		{ label: "GIF headers", header: gifHeader, contentType: "image/gif", key: "image.gif", mediaType: "image/gif" },
		{ label: "JPEG headers", header: jpegHeader, contentType: "image/jpeg", key: "image.jpg", mediaType: "image/jpeg" },
		{
			label: "WebP VP8X headers",
			header: webpHeader,
			contentType: "image/webp",
			key: "image.webp",
			mediaType: "image/webp",
		},
		{
			label: "lossy WebP headers",
			header: webpLossyHeader,
			contentType: "image/webp",
			key: "lossy.webp",
			mediaType: "image/webp",
		},
		{
			label: "lossless WebP headers",
			header: webpLosslessHeader,
			contentType: "image/webp",
			key: "lossless.webp",
			mediaType: "image/webp",
		},
		{
			label: "JPEG headers after a bounded metadata segment",
			header: jpegHeaderWithMetadataSegment,
			contentType: "image/jpeg",
			key: "metadata-first.jpg",
			mediaType: "image/jpeg",
		},
		{
			label: "JPEG headers after a restart marker",
			header: jpegHeaderWithRestartMarker,
			contentType: "image/jpeg",
			key: "restart-marker.jpg",
			mediaType: "image/jpeg",
		},
		{
			label: "JPEG headers after padding bytes",
			header: jpegHeaderWithPaddingBytes,
			contentType: "image/jpeg",
			key: "padded-marker.jpg",
			mediaType: "image/jpeg",
		},
		{
			label: "byte signatures conflicting with the provider content type",
			header: jpegHeader,
			contentType: "image/png",
			key: "extensionless",
			mediaType: "image/jpeg",
		},
		{
			label: "generic binary PNG payloads",
			header: pngHeader,
			contentType: "application/octet-stream",
			key: "extensionless",
			mediaType: "image/png",
		},
		{
			label: "generic binary GIF payloads",
			header: gifHeader,
			contentType: "application/octet-stream; charset=binary",
			key: "extensionless",
			mediaType: "image/gif",
		},
		{
			label: "generic binary JPEG payloads",
			header: jpegHeader,
			contentType: "application/octet-stream",
			key: "extensionless",
			mediaType: "image/jpeg",
		},
		{
			label: "generic binary WebP payloads",
			header: webpHeader,
			contentType: "application/octet-stream",
			key: "extensionless",
			mediaType: "image/webp",
		},
	])("reads the media type and dimensions from $label", ({ header, contentType, key, mediaType }) => {
		const small = header(48, 32);

		expect(preview(small, contentType, key)).toEqual({
			kind: "image",
			title: key,
			contentType,
			bytesFetched: small.byteLength,
			dataUrl: `data:${mediaType};base64,${small.toString("base64")}`,
		});
		// The pixel-cap message is the only place the parsed width and height surface.
		expect(preview(header(12_000, 9_000), contentType, key)).toEqual(
			expect.objectContaining({
				kind: "too-large",
				message: expect.stringContaining("Image dimensions 12,000 x 9,000 exceed"),
			}),
		);
	});

	it.each([
		{ label: "payloads without any image signature", bytes: Buffer.from("not-an-image") },
		{ label: "GIF-like prefixes without a GIF version", bytes: weakGifPrefix() },
	])("does not treat generic binary $label as an image", ({ bytes }) => {
		expect(preview(bytes, "application/octet-stream", "binary.bin")).toEqual(
			expect.objectContaining({
				kind: "unsupported",
				message: "Unsupported preview type. Download the object to inspect it.",
			}),
		);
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
			label: "zero-height PNG headers",
			bytes: pngHeader(24, 0),
			contentType: "image/png",
			key: "image.png",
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
	])("reports $label as an unsupported image", ({ bytes, contentType, key }) => {
		expect(preview(bytes, contentType, key)).toEqual({
			kind: "unsupported",
			title: key,
			contentType,
			bytesFetched: bytes.byteLength,
			message: "Unsupported image preview format. Download the object to inspect it.",
		});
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
