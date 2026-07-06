export {
  copyObjectTaggingDirective,
  encodeCopySource,
  ensureObjectTaggingSupported,
  isUnsupportedProviderOperationError,
  isUnsupportedServerSideCopyError,
  providerCapabilitiesFor,
  sdkStorageClass,
  sendCopyObjectWithTaggingFallback,
  type ProviderCapabilities,
} from "./s3CopySupport.js";
export { clientSideCopyObject } from "./s3ClientSideCopyOperations.js";
export { multipartCopyObject } from "./s3MultipartCopyOperations.js";
export type {
  ClientSideCopyOptions,
  CopyObjectClients,
  CopyObjectIdentity,
  CopySdkRunner,
  MultipartCopyOptions,
} from "./s3CopyOperationTypes.js";
