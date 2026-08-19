export {
  type ProviderCapabilities,
  copyObjectTaggingDirective,
  ensureObjectTaggingSupported,
  providerCapabilitiesFor,
} from "./s3CopyCapabilities.js";
export { encodeCopySource, sdkStorageClass } from "./s3CopyEncoding.js";
export { sendCopyObjectWithTaggingFallback } from "./s3CopyFallback.js";
export {
  isUnsupportedProviderOperationError,
  isUnsupportedServerSideCopyError,
} from "./s3CopyProviderErrors.js";
export { clientSideCopyObject } from "./s3ClientSideCopyOperations.js";
export { multipartCopyObject } from "./s3MultipartCopyOperations.js";
export type {
  ClientSideCopyOptions,
  CopyObjectClients,
  CopyObjectIdentity,
  CopySdkRunner,
  MultipartCopyOptions,
} from "./s3CopyOperationTypes.js";
