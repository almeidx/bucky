import { CopyObjectCommand, type CopyObjectCommandInput, type S3Client } from "@aws-sdk/client-s3";
import {
  isUnsupportedCopyTaggingDirectiveError,
  isUnsupportedProviderOperationError,
  isUnsupportedServerSideCopyError,
  shouldStreamCopyAfterTaggingDirectiveError,
} from "./s3CopyProviderErrors.js";

export async function sendCopyObjectWithTaggingFallback(input: {
  client: S3Client;
  input: CopyObjectCommandInput;
  abortSignal?: AbortSignal;
  runSdk<T>(fn: () => Promise<T>): Promise<T>;
  onUnsupportedTaggingDirective?: () => Promise<void>;
}): Promise<void> {
  try {
    await input.runSdk(() =>
      input.client.send(new CopyObjectCommand(input.input), { abortSignal: input.abortSignal }),
    );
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
    if (
      !taggingDirectiveUnsupported &&
      !(input.input.TaggingDirective && isUnsupportedProviderOperationError(error))
    ) {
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
