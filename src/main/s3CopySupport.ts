export {
  copyObjectTaggingDirective,
  ensureObjectTaggingSupported,
  providerCapabilitiesFor,
  type ProviderCapabilities,
} from "./s3CopyCapabilities.js";
export { encodeCopySource, encodeTagging, sdkStorageClass } from "./s3CopyEncoding.js";
export { sendCopyObjectWithTaggingFallback } from "./s3CopyFallback.js";
export {
  isUnsupportedProviderOperationError,
  isUnsupportedServerSideCopyError,
} from "./s3CopyProviderErrors.js";
