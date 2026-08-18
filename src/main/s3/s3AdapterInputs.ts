export {
  normalizeAdapterBucketIdentity,
  normalizeAdapterConnectionId,
  normalizeAdapterObjectIdentity,
  type AdapterBucketIdentity,
  type AdapterObjectIdentity,
  type S3OperationOptions,
} from "./s3AdapterIdentityInputs.js";
export {
  normalizeAdapterRequiredString,
  normalizeMultipartCopyThresholdBytes,
  normalizeRememberedRegionPart,
} from "./s3AdapterInputPrimitives.js";
export {
  normalizeAdapterCopyInput,
  normalizeAdapterCreateObjectInput,
  normalizeAdapterDeleteInput,
  normalizeAdapterPutObjectInput,
  type AdapterCopyInput,
  type AdapterDeleteInput,
  type AdapterPutObjectInput,
} from "./s3AdapterMutationInputs.js";
export {
  normalizeAdapterDirectJumpInput,
  normalizeAdapterListPrefixInput,
  normalizeAdapterPresignRequest,
  normalizeAdapterPreviewRequest,
  normalizeAdapterRecursiveListInput,
} from "./s3AdapterRequestInputs.js";
