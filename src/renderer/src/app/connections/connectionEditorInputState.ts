import type {
  ConnectionId,
  CreateConnectionInput,
  SecretPayload,
  UpdateConnectionInput,
} from "../../../../shared/types.js";
import type { ConnectionFormValues } from "../../components/connections/connectionFormTypes.js";

export type ConnectionSaveRequest =
  | { kind: "create"; input: CreateConnectionInput }
  | { kind: "update"; input: UpdateConnectionInput };

export function connectionInputFromValues(
  values: ConnectionFormValues,
): Omit<CreateConnectionInput, "secret"> {
  return {
    displayName: values.displayName,
    provider: values.provider,
    endpoint: values.endpoint,
    region: values.region,
    addressing: values.addressing,
    customCaBundlePath: stringOrUndefined(values.customCaBundlePath),
    skipTlsVerify: values.skipTlsVerify,
    acceptedHttpWarning: values.acceptedHttpWarning,
    acceptedTlsWarning: values.acceptedTlsWarning,
    acceptPlaintextStorage: values.acceptPlaintextStorage,
    pinnedBuckets: parsePinnedBuckets(values.pinnedBuckets),
  };
}

export function connectionSecretFromValues(values: ConnectionFormValues): SecretPayload {
  return {
    accessKeyId: values.accessKeyId,
    secretAccessKey: values.secretAccessKey,
    sessionToken: stringOrUndefined(values.sessionToken),
    sessionExpiresAt: stringOrUndefined(values.sessionExpiresAt),
  };
}

export function createConnectionInputFromValues(
  values: ConnectionFormValues,
): CreateConnectionInput {
  return {
    ...connectionInputFromValues(values),
    secret: connectionSecretFromValues(values),
  };
}

export function updateConnectionInputFromValues(
  connectionId: ConnectionId,
  values: ConnectionFormValues,
): UpdateConnectionInput {
  const secret = connectionSecretFromValues(values);
  return {
    ...connectionInputFromValues(values),
    id: connectionId,
    ...(secret.accessKeyId && secret.secretAccessKey ? { secret } : {}),
  };
}

export function connectionSaveRequest(
  values: ConnectionFormValues,
  editingConnectionId?: ConnectionId,
): ConnectionSaveRequest {
  return editingConnectionId
    ? { kind: "update", input: updateConnectionInputFromValues(editingConnectionId, values) }
    : { kind: "create", input: createConnectionInputFromValues(values) };
}

export function parsePinnedBuckets(value: string): string[] {
  return value
    .split(/[,\n]/u)
    .map((bucket) => bucket.trim())
    .filter(Boolean);
}

export function stringOrUndefined(value: string | undefined): string | undefined {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : undefined;
}
