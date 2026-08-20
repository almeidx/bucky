import { ListObjectsV2Command } from "@aws-sdk/client-s3";
import { MAX_LIST_KEYS } from "../../shared/constants.js";
import { escapeKeyForDisplay } from "../../shared/modelObjectRows.js";
import type {
  ConnectionId,
  ConnectionMetadata,
  DiagnosticEntry,
  ListPrefixInput,
  ListPrefixResult,
  ObjectRow,
} from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import type { S3OperationOptions } from "./s3AdapterIdentityInputs.js";
import { normalizeAdapterListPrefixInput } from "./s3AdapterRequestInputs.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";
import { commonPrefixToRow, objectToRow, providerContinuationToken } from "./s3ProviderValues.js";

export interface S3PrefixListingHost {
  bundle(connectionId: ConnectionId, bucket?: string): Promise<S3ClientBundle>;
  runSdk<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T>;
  addDiagnostic(entry: Omit<DiagnosticEntry, "id" | "at">): void;
  markSuccessfulOperation(connection: ConnectionMetadata, message: string): Promise<void>;
}

export async function listPrefixOperation(
  host: S3PrefixListingHost,
  input: ListPrefixInput,
  options: S3OperationOptions = {},
): Promise<ListPrefixResult> {
  const started = performance.now();
  const normalizedInput = normalizeAdapterListPrefixInput(input);
  const { client, connection } = await host.bundle(
    normalizedInput.connectionId,
    normalizedInput.bucket,
  );
  try {
    const response = await host.runSdk(normalizedInput.connectionId, () =>
      client.send(
        new ListObjectsV2Command({
          Bucket: normalizedInput.bucket,
          Prefix: normalizedInput.prefix,
          Delimiter: "/",
          MaxKeys: MAX_LIST_KEYS,
          ContinuationToken: normalizedInput.continuationToken,
        }),
        { abortSignal: options.abortSignal },
      ),
    );
    const prefixRows = (response.CommonPrefixes ?? []).map((prefix) =>
      commonPrefixToRow(prefix, normalizedInput.prefix),
    );
    const objectRows = (response.Contents ?? []).map((object) =>
      objectToRow(object, normalizedInput.prefix),
    );
    const rows = [...prefixRows, ...objectRows].filter((row): row is ObjectRow => Boolean(row));
    const continuationToken = providerContinuationToken(response.NextContinuationToken);
    const isTruncated = response.IsTruncated === true && continuationToken !== undefined;
    host.addDiagnostic({
      connectionId: normalizedInput.connectionId,
      bucket: normalizedInput.bucket,
      operation: "list-prefix",
      endpoint: connection.endpoint,
      region: connection.region,
      durationMs: Math.round(performance.now() - started),
      message: `Loaded ${rows.length} rows for ${normalizedInput.bucket}/${escapeKeyForDisplay(normalizedInput.prefix)}`,
    });
    await host.markSuccessfulOperation(
      connection,
      `Successfully listed ${normalizedInput.bucket}/${escapeKeyForDisplay(normalizedInput.prefix)}`,
    );
    return {
      bucket: normalizedInput.bucket,
      prefix: normalizedInput.prefix,
      rows,
      continuationToken: isTruncated ? continuationToken : undefined,
      isTruncated,
      loadedCount: rows.length,
      statusMessage: isTruncated
        ? "More rows available."
        : response.IsTruncated === true
          ? "Provider did not return a usable continuation token."
          : "End of prefix.",
    };
  } catch (error) {
    const normalized = normalizeError(error, "list prefix");
    host.addDiagnostic({
      connectionId: normalizedInput.connectionId,
      bucket: normalizedInput.bucket,
      operation: "list-prefix",
      endpoint: connection.endpoint,
      region: connection.region,
      durationMs: Math.round(performance.now() - started),
      httpStatus: normalized.httpStatus,
      providerRequestId: normalized.providerRequestId,
      retryCount: normalized.retryCount,
      message: normalized.message,
      raw: normalized.redactedDetail,
    });
    throw normalized;
  }
}
