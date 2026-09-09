import { CONNECTION_CREATION_ROLLBACK_FAILED_ERROR } from "../../shared/constants.js";
import type {
  ConnectionId,
  ConnectionMetadata,
  CreateConnectionInput,
  SecretPayload,
} from "../../shared/types.js";
import { redactText } from "../security/redaction.js";

interface ConnectionCreationHost {
  configStore: {
    upsertConnection(input: CreateConnectionInput): Promise<ConnectionMetadata>;
    removeConnection(id: ConnectionId): Promise<void>;
  };
  secretStore: {
    saveSecret(
      connection: ConnectionMetadata,
      secret: SecretPayload,
      options?: { allowPlaintextFallback?: boolean },
    ): Promise<ConnectionMetadata>;
  };
}

export async function createConnectionWithSecret(
  host: ConnectionCreationHost,
  input: CreateConnectionInput,
): Promise<ConnectionMetadata> {
  const connection = await host.configStore.upsertConnection(input);
  try {
    await host.secretStore.saveSecret(connection, input.secret, {
      allowPlaintextFallback: input.acceptPlaintextStorage === true,
    });
  } catch (saveError) {
    try {
      await host.configStore.removeConnection(connection.id);
    } catch (rollbackError) {
      // Electron forwards only the message to the renderer, so include both failures there.
      throw new AggregateError(
        [saveError, rollbackError],
        `${CONNECTION_CREATION_ROLLBACK_FAILED_ERROR} The unfinished connection may remain. Restart Bucky and remove it before retrying. Credential save: ${errorMessage(saveError)} Cleanup: ${errorMessage(rollbackError)}`,
        { cause: saveError },
      );
    }
    throw saveError;
  }
  return connection;
}

function errorMessage(error: unknown): string {
  return redactText(error instanceof Error ? error.message : String(error));
}
