import { escapeKeyForDisplay } from "../../../../../../shared/model.js";
import type { HeadObjectDetails } from "../../../../../../shared/types.js";

export function optimisticRenameInspectorDetails(
  current: HeadObjectDetails | undefined,
  sourceKey: string,
  destinationKey: string,
  bucket: string,
): HeadObjectDetails | undefined {
  return current?.key === sourceKey
    ? {
        ...current,
        key: destinationKey,
        escapedKey: escapeKeyForDisplay(destinationKey),
        s3Uri: `s3://${bucket}/${destinationKey}`,
      }
    : current;
}
