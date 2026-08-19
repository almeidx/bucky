import type { PreviewResult } from "../../shared/types.js";
import { textualPreviewKind } from "./s3PreviewTextClassification.js";
import { decodePreviewText } from "./s3PreviewTextDecoding.js";

export function previewTextResult(input: {
  bytes: Buffer;
  contentType: string | undefined;
  key: string;
}): PreviewResult {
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
