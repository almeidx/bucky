import { providerErrorSearchText } from "../errors/providerErrorSearchText.js";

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

export function isUnsupportedCopyTaggingDirectiveError(error: unknown): boolean {
  const text = providerErrorSearchText(error);
  return hasCopyTaggingDirectiveMarker(text) && isUnsupportedProviderOperationText(text);
}

export function shouldStreamCopyAfterTaggingDirectiveError(error: unknown): boolean {
  const text = providerErrorSearchText(error);
  return (
    hasCopyTaggingDirectiveMarker(text) && text.includes("copy") && text.includes("not implemented")
  );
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
