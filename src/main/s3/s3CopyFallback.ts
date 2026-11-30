import { CopyObjectCommand, type CopyObjectCommandInput, type S3Client } from "@aws-sdk/client-s3";

export async function sendCopyObjectWithTaggingFallback(input: {
	client: S3Client;
	input: CopyObjectCommandInput;
	abortSignal?: AbortSignal;
	runSdk: <T>(fn: () => Promise<T>) => Promise<T>;
	onUnsupportedTaggingDirective?: () => Promise<void>;
}): Promise<void> {
	try {
		await input.runSdk(() => input.client.send(new CopyObjectCommand(input.input), { abortSignal: input.abortSignal }));
	} catch (error) {
		const taggingDirectiveUnsupported = isUnsupportedCopyTaggingDirectiveError(error);
		if (
			taggingDirectiveUnsupported &&
			input.onUnsupportedTaggingDirective &&
			shouldStreamCopyAfterTaggingDirectiveError(error)
		) {
			await input.onUnsupportedTaggingDirective();
			return;
		}
		if (
			!taggingDirectiveUnsupported &&
			input.onUnsupportedTaggingDirective &&
			isUnsupportedServerSideCopyError(error)
		) {
			await input.onUnsupportedTaggingDirective();
			return;
		}
		if (!taggingDirectiveUnsupported && !(input.input.TaggingDirective && isUnsupportedProviderOperationError(error))) {
			throw error;
		}
		if (!input.input.TaggingDirective) {
			if (input.onUnsupportedTaggingDirective) {
				await input.onUnsupportedTaggingDirective();
				return;
			}
			throw error;
		}
		const retryInput: CopyObjectCommandInput = { ...input.input };
		delete retryInput.TaggingDirective;
		try {
			await input.runSdk(() =>
				input.client.send(new CopyObjectCommand(retryInput), { abortSignal: input.abortSignal }),
			);
		} catch (retryError) {
			if (
				input.onUnsupportedTaggingDirective &&
				(isUnsupportedCopyTaggingDirectiveError(retryError) ||
					isUnsupportedServerSideCopyError(retryError) ||
					isUnsupportedProviderOperationError(retryError))
			) {
				await input.onUnsupportedTaggingDirective();
				return;
			}
			throw retryError;
		}
	}
}

export function isUnsupportedServerSideCopyError(error: unknown): boolean {
	const text = providerErrorSearchText(error);
	return (
		isUnsupportedProviderOperationText(text) &&
		(text.includes("copyobject") ||
			text.includes("copy object") ||
			text.includes("uploadpartcopy") ||
			text.includes("upload part copy") ||
			text.includes("multipart copy") ||
			text.includes("part copy") ||
			text.includes("x-amz-copy-source") ||
			text.includes("copy-source"))
	);
}

export function isUnsupportedProviderOperationError(error: unknown): boolean {
	return isUnsupportedProviderOperationText(providerErrorSearchText(error));
}

function isUnsupportedCopyTaggingDirectiveError(error: unknown): boolean {
	const text = providerErrorSearchText(error);
	return hasCopyTaggingDirectiveMarker(text) && isUnsupportedProviderOperationText(text);
}

function shouldStreamCopyAfterTaggingDirectiveError(error: unknown): boolean {
	const text = providerErrorSearchText(error);
	return hasCopyTaggingDirectiveMarker(text) && text.includes("copy") && text.includes("not implemented");
}

function hasCopyTaggingDirectiveMarker(text: string): boolean {
	return (
		text.includes("x-amz-tagging-directive") ||
		text.includes("taggingdirective") ||
		text.includes("tagging directive") ||
		text.includes("tagging-directive")
	);
}

function isUnsupportedProviderOperationText(text: string): boolean {
	return (
		text.includes("notimplemented") ||
		text.includes("not implemented") ||
		text.includes("unsupported") ||
		text.includes("not supported")
	);
}

function providerErrorSearchText(error: unknown): string {
	const parts: string[] = [];
	collectProviderErrorText(error, parts, new Set(), 0);
	return parts.join(" ").toLowerCase();
}

const PROVIDER_ERROR_TEXT_KEYS = [
	"name",
	"message",
	"Code",
	"code",
	"Header",
	"Value",
	"$metadata",
	"$response",
	"cause",
] as const;

function collectProviderErrorText(value: unknown, parts: string[], seen: Set<object>, depth: number): void {
	if (parts.length > 200 || depth > 4) {
		return;
	}
	if (typeof value === "string") {
		parts.push(value);
		return;
	}
	if (typeof value === "number" || typeof value === "boolean") {
		parts.push(String(value));
		return;
	}
	if (!value || typeof value !== "object") {
		return;
	}
	if (seen.has(value)) {
		return;
	}
	seen.add(value);
	if (value instanceof Error) {
		parts.push(value.name, value.message);
		collectProviderErrorText(value.cause, parts, seen, depth + 1);
	}
	const record = value as Record<string, unknown>;
	for (const key of PROVIDER_ERROR_TEXT_KEYS) {
		collectProviderErrorProperty(record, key, parts, seen, depth);
	}
	const knownKeys = new Set<string>(PROVIDER_ERROR_TEXT_KEYS);
	for (const [key, entryValue] of Object.entries(record).slice(0, 64)) {
		if (knownKeys.has(key)) {
			continue;
		}
		parts.push(key);
		collectProviderErrorText(entryValue, parts, seen, depth + 1);
	}
}

function collectProviderErrorProperty(
	record: Record<string, unknown>,
	key: string,
	parts: string[],
	seen: Set<object>,
	depth: number,
): void {
	if (!(key in record)) {
		return;
	}
	let entryValue: unknown;
	try {
		entryValue = record[key];
	} catch {
		return;
	}
	parts.push(key);
	collectProviderErrorText(entryValue, parts, seen, depth + 1);
}
