import { detect } from "chardet";
import { decode } from "iconv-lite";
import { DEFAULT_IMAGE_PIXEL_LIMIT } from "../../shared/constants.js";
import { formatCount } from "../../shared/modelFormatting.js";
import { sanitizeControlText } from "../../shared/modelTextEscaping.js";
import type { PreviewResult } from "../../shared/types.js";

type ImageMediaType = "image/gif" | "image/jpeg" | "image/png" | "image/webp";

type ImageDimensions = {
	width: number;
	height: number;
};

type ImagePreviewInfo = ImageDimensions & {
	mediaType: ImageMediaType;
};

export function previewTooLargeResult(input: {
	key: string;
	contentType: string | undefined;
	bytesFetched: number;
}): PreviewResult {
	return {
		kind: "too-large",
		title: input.key,
		bytesFetched: input.bytesFetched,
		contentType: input.contentType,
		message: "Object exceeds the preview byte cap. Download it to inspect the full content.",
	};
}

export function previewResultFromBytes(input: {
	bytes: Buffer;
	contentType: string | undefined;
	key: string;
}): PreviewResult {
	if (input.contentType?.toLowerCase().startsWith("image/")) {
		return previewImageResult(input);
	}
	const detectedImage = genericBinaryImagePreviewInfo(input.bytes, input.contentType);
	if (detectedImage) {
		return previewImageResult(input, detectedImage);
	}
	if (isTextual(input.contentType, input.key)) {
		return previewTextResult(input);
	}
	return {
		kind: "unsupported",
		title: input.key,
		contentType: input.contentType,
		bytesFetched: input.bytes.byteLength,
		message: "Unsupported preview type. Download the object to inspect it.",
	};
}

function previewImageResult(
	input: {
		bytes: Buffer;
		contentType: string | undefined;
		key: string;
	},
	detectedImage?: ImagePreviewInfo,
): PreviewResult {
	const image = detectedImage ?? imagePreviewInfo(input.bytes, input.contentType ?? "", input.key);
	if (!image) {
		return {
			kind: "unsupported",
			title: input.key,
			contentType: input.contentType,
			bytesFetched: input.bytes.byteLength,
			message: "Unsupported image preview format. Download the object to inspect it.",
		};
	}
	if (image.width * image.height > DEFAULT_IMAGE_PIXEL_LIMIT) {
		return {
			kind: "too-large",
			title: input.key,
			contentType: input.contentType,
			bytesFetched: input.bytes.byteLength,
			message: `Image dimensions ${formatCount(image.width)} x ${formatCount(image.height)} exceed the preview pixel cap. Download it to inspect the full content.`,
		};
	}
	return {
		kind: "image",
		title: input.key,
		contentType: input.contentType,
		bytesFetched: input.bytes.byteLength,
		dataUrl: `data:${image.mediaType};base64,${input.bytes.toString("base64")}`,
	};
}

function previewTextResult(input: { bytes: Buffer; contentType: string | undefined; key: string }): PreviewResult {
	const text = decodePreviewText(input.bytes, input.contentType);
	if (text === undefined) {
		return {
			kind: "unsupported",
			title: input.key,
			contentType: input.contentType,
			bytesFetched: input.bytes.byteLength,
			message: "Text preview could not be decoded safely. Download the object to inspect it.",
		};
	}
	return {
		kind: textualPreviewKind(input.contentType, input.key),
		title: input.key,
		contentType: input.contentType,
		bytesFetched: input.bytes.byteLength,
		text,
	};
}

function imagePreviewInfo(bytes: Buffer, contentType: string, key: string): ImagePreviewInfo | undefined {
	const detected = imagePreviewInfoFromBytes(bytes);
	if (detected) {
		return detected;
	}
	const lowerType = contentType.toLowerCase();
	const lowerKey = key.toLowerCase();
	if (lowerType.includes("png") || lowerKey.endsWith(".png")) {
		return imagePreviewInfoOrUndefined(pngDimensions(bytes), "image/png");
	}
	if (lowerType.includes("gif") || lowerKey.endsWith(".gif")) {
		return imagePreviewInfoOrUndefined(gifDimensions(bytes), "image/gif");
	}
	if (lowerType.includes("jpeg") || lowerType.includes("jpg") || /\.jpe?g$/iu.test(lowerKey)) {
		return imagePreviewInfoOrUndefined(jpegDimensions(bytes), "image/jpeg");
	}
	if (lowerType.includes("webp") || lowerKey.endsWith(".webp")) {
		return imagePreviewInfoOrUndefined(webpDimensions(bytes), "image/webp");
	}
	return undefined;
}

function genericBinaryImagePreviewInfo(bytes: Buffer, contentType: string | undefined): ImagePreviewInfo | undefined {
	const mediaType = contentType?.split(";", 1)[0]?.trim().toLowerCase();
	return mediaType === "application/octet-stream" ? imagePreviewInfoFromBytes(bytes) : undefined;
}

function imagePreviewInfoFromBytes(bytes: Buffer): ImagePreviewInfo | undefined {
	const detected = imageDimensionsFromSignature(bytes);
	return detected ? { ...detected.dimensions, mediaType: detected.mediaType } : undefined;
}

function imagePreviewInfoOrUndefined(
	dimensions: ImageDimensions | undefined,
	mediaType: ImageMediaType,
): ImagePreviewInfo | undefined {
	return dimensions ? { ...dimensions, mediaType } : undefined;
}

function imageDimensionsFromSignature(
	bytes: Buffer,
): { dimensions: ImageDimensions; mediaType: ImageMediaType } | undefined {
	if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
		return imageDimensionsWithMediaType(pngDimensions(bytes), "image/png");
	}
	if (hasGifSignature(bytes)) {
		return imageDimensionsWithMediaType(gifDimensions(bytes), "image/gif");
	}
	if (bytes[0] === 0xff && bytes[1] === 0xd8) {
		return imageDimensionsWithMediaType(jpegDimensions(bytes), "image/jpeg");
	}
	if (bytes.subarray(0, 4).equals(Buffer.from("RIFF")) && bytes.subarray(8, 12).equals(Buffer.from("WEBP"))) {
		return imageDimensionsWithMediaType(webpDimensions(bytes), "image/webp");
	}
	return undefined;
}

function pngDimensions(bytes: Buffer): ImageDimensions | undefined {
	if (
		bytes.byteLength < 24 ||
		!bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
	) {
		return undefined;
	}
	const width = bytes.readUInt32BE(16);
	const height = bytes.readUInt32BE(20);
	return dimensionsOrUndefined(width, height);
}

function gifDimensions(bytes: Buffer): ImageDimensions | undefined {
	if (bytes.byteLength < 10 || !hasGifSignature(bytes)) {
		return undefined;
	}
	return dimensionsOrUndefined(bytes.readUInt16LE(6), bytes.readUInt16LE(8));
}

function hasGifSignature(bytes: Buffer): boolean {
	const signature = bytes.subarray(0, 6).toString("ascii");
	return signature === "GIF87a" || signature === "GIF89a";
}

function imageDimensionsWithMediaType(
	dimensions: ImageDimensions | undefined,
	mediaType: ImageMediaType,
): { dimensions: ImageDimensions; mediaType: ImageMediaType } | undefined {
	return dimensions ? { dimensions, mediaType } : undefined;
}

function webpDimensions(bytes: Buffer): ImageDimensions | undefined {
	if (
		bytes.byteLength < 30 ||
		!bytes.subarray(0, 4).equals(Buffer.from("RIFF")) ||
		!bytes.subarray(8, 12).equals(Buffer.from("WEBP"))
	) {
		return undefined;
	}
	const chunk = bytes.subarray(12, 16).toString("ascii");
	if (chunk === "VP8X" && bytes.byteLength >= 30) {
		return dimensionsOrUndefined(1 + readUInt24LE(bytes, 24), 1 + readUInt24LE(bytes, 27));
	}
	if (chunk === "VP8 " && bytes.byteLength >= 30) {
		return dimensionsOrUndefined(bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff);
	}
	if (chunk === "VP8L" && bytes.byteLength >= 25 && bytes[20] === 0x2f) {
		const b0 = bytes[21]!;
		const b1 = bytes[22]!;
		const b2 = bytes[23]!;
		const b3 = bytes[24]!;
		return dimensionsOrUndefined(
			1 + (((b1 & 0x3f) << 8) | b0),
			1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
		);
	}
	return undefined;
}

function readUInt24LE(bytes: Buffer, offset: number): number {
	return bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16);
}

function jpegDimensions(bytes: Buffer): ImageDimensions | undefined {
	if (bytes.byteLength < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
		return undefined;
	}
	let offset = 2;
	while (offset + 1 < bytes.byteLength) {
		if (bytes[offset] !== 0xff) {
			offset += 1;
			continue;
		}
		const marker = bytes[offset + 1];
		offset += 2;
		if (marker === undefined || marker === 0xd9 || marker === 0xda) {
			break;
		}
		if (marker >= 0xd0 && marker <= 0xd7) {
			continue;
		}
		if (offset + 2 > bytes.byteLength) {
			break;
		}
		const length = bytes.readUInt16BE(offset);
		if (length < 2 || offset + length > bytes.byteLength) {
			break;
		}
		if (isStartOfFrameMarker(marker)) {
			if (length < 7) {
				break;
			}
			const height = bytes.readUInt16BE(offset + 3);
			const width = bytes.readUInt16BE(offset + 5);
			return dimensionsOrUndefined(width, height);
		}
		offset += length;
	}
	return undefined;
}

function isStartOfFrameMarker(marker: number): boolean {
	return (
		(marker >= 0xc0 && marker <= 0xc3) ||
		(marker >= 0xc5 && marker <= 0xc7) ||
		(marker >= 0xc9 && marker <= 0xcb) ||
		(marker >= 0xcd && marker <= 0xcf)
	);
}

function dimensionsOrUndefined(width: number, height: number): ImageDimensions | undefined {
	return width > 0 && height > 0 ? { width, height } : undefined;
}

function isTextual(contentType: string | undefined, key: string): boolean {
	const lowerType = contentType?.toLowerCase() ?? "";
	if (lowerType.startsWith("text/")) {
		return true;
	}
	if (/(json|xml|csv|yaml|toml|log|javascript|typescript|shell|x-sh|sql|properties)/u.test(lowerType)) {
		return true;
	}
	if (/\.(txt|json|csv|log|mdx?|xml|ya?ml|toml|ini|cfg|conf|properties|env|sh|sql)$/iu.test(key)) {
		return true;
	}
	const lowerBasename = key.slice(key.lastIndexOf("/") + 1).toLowerCase();
	return COMMON_TEXT_BASENAMES.has(lowerBasename);
}

function textualPreviewKind(
	contentType: string | undefined,
	key: string,
): Extract<PreviewResult["kind"], "text" | "json" | "csv" | "log"> {
	const lowerType = contentType?.toLowerCase() ?? "";
	const lowerKey = key.toLowerCase();
	if (lowerType.includes("json") || lowerKey.endsWith(".json")) {
		return "json";
	}
	if (lowerType.includes("csv") || lowerKey.endsWith(".csv")) {
		return "csv";
	}
	if (lowerType.includes("log") || lowerKey.endsWith(".log")) {
		return "log";
	}
	return "text";
}

const COMMON_TEXT_BASENAMES = new Set([
	".dockerignore",
	".editorconfig",
	".env",
	".eslintignore",
	".eslintrc",
	".gitattributes",
	".gitignore",
	".npmignore",
	".npmrc",
	".prettierrc",
	".yarnrc",
	"changelog",
	"containerfile",
	"copying",
	"dockerfile",
	"license",
	"licence",
	"makefile",
	"notice",
	"readme",
]);

function decodePreviewText(bytes: Buffer, contentType: string | undefined): string | undefined {
	const declaredCharset = charsetFromContentType(contentType);
	if (declaredCharset) {
		const decoded = decodePreviewTextWithEncoding(bytes, declaredCharset);
		if (decoded !== undefined) {
			return decoded;
		}
	}
	const detectedEncoding = detectedPreviewEncoding(bytes);
	if (detectedEncoding) {
		const decoded = decodePreviewTextWithEncoding(bytes, detectedEncoding);
		if (decoded !== undefined) {
			return decoded;
		}
	}
	return decodePreviewTextWithEncoding(bytes, "utf8");
}

function detectedPreviewEncoding(bytes: Buffer): string | undefined {
	try {
		return normalizePreviewEncoding(detect(bytes));
	} catch {
		return undefined;
	}
}

function decodePreviewTextWithEncoding(bytes: Buffer, encoding: string): string | undefined {
	try {
		return sanitizeControlText(decode(bytes, encoding));
	} catch {
		return undefined;
	}
}

const CHARSET_PARAMETER_PATTERN = /(?:^|;)\s*charset\s*=\s*(?:"([^"]*)"|([^;]*))/iu;
const MAX_PREVIEW_ENCODING_LABEL_LENGTH = 64;

function charsetFromContentType(contentType: string | undefined): string | undefined {
	const match = CHARSET_PARAMETER_PATTERN.exec(contentType ?? "");
	if (!match) {
		return undefined;
	}
	return normalizePreviewEncoding(match[1] ?? match[2]);
}

function normalizePreviewEncoding(value: unknown): string | undefined {
	if (typeof value !== "string") {
		return undefined;
	}
	const encoding = value.trim().toLowerCase();
	return encoding && encoding.length <= MAX_PREVIEW_ENCODING_LABEL_LENGTH && !hasControlCharacter(encoding)
		? encoding
		: undefined;
}

function hasControlCharacter(value: string): boolean {
	return Array.from(value).some((character) => {
		const code = character.charCodeAt(0);
		return code < 0x20 || code === 0x7f;
	});
}
