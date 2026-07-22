import type { _Object, CommonPrefix } from "@aws-sdk/client-s3";
import { makeObjectRow } from "../../shared/model.js";
import type { ObjectRow } from "../../shared/types.js";
import {
  dateToIsoString,
  normalizeOptionalProviderString,
  providerNonNegativeNumber,
  providerString,
} from "./s3ProviderValuePrimitives.js";

export function commonPrefixToRow(
  prefix: CommonPrefix,
  currentPrefix: string,
): ObjectRow | undefined {
  const key = providerString(prefix.Prefix);
  if (!key || key === currentPrefix) {
    return undefined;
  }
  return makeObjectRow({
    key,
    prefix: currentPrefix,
    type: "prefix",
  });
}

export function objectToRow(object: _Object, currentPrefix: string): ObjectRow | undefined {
  const key = providerString(object.Key);
  if (!key) {
    return undefined;
  }
  const size = providerNonNegativeNumber(object.Size);
  if (key === currentPrefix && currentPrefix.endsWith("/") && size === 0) {
    return undefined;
  }
  return makeObjectRow({
    key,
    prefix: currentPrefix,
    type: key.endsWith("/") && size === 0 ? "folder-marker" : "object",
    size,
    lastModified: dateToIsoString(object.LastModified),
    etag: normalizeOptionalProviderString(object.ETag),
    storageClass: normalizeOptionalProviderString(object.StorageClass),
  });
}
