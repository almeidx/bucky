import { lookup as lookupMime } from "mime-types";
import { DEFAULT_PREVIEW_BYTE_LIMIT } from "../../shared/constants.js";
import type { PreviewResult } from "../../shared/types.js";
import { previewBodyToBuffer } from "./s3PreviewBody.js";
import { previewReadErrorResult, previewResultFromBytes } from "./s3PreviewResultBuilders.js";

export { previewTooLargeResult } from "./s3PreviewResultBuilders.js";

export function inferPreviewContentType(
  responseContentType: unknown,
  headContentType: string | undefined,
  key: string,
): string | undefined {
  return (
    normalizeOptionalProviderString(responseContentType) ??
    headContentType ??
    normalizeOptionalProviderString(lookupMime(key))
  );
}

export async function previewResultFromBody(input: {
  body: unknown;
  contentType: string | undefined;
  key: string;
}): Promise<PreviewResult> {
  let bytes: Buffer;
  try {
    bytes = await previewBodyToBuffer(input.body, DEFAULT_PREVIEW_BYTE_LIMIT);
  } catch (error) {
    return previewReadErrorResult(error, {
      contentType: input.contentType,
      key: input.key,
    });
  }
  return previewResultFromBytes({
    bytes,
    contentType: input.contentType,
    key: input.key,
  });
}

function normalizeOptionalProviderString(value: unknown): string | undefined {
  const normalized = typeof value === "string" ? value.trim() : undefined;
  return normalized || undefined;
}
