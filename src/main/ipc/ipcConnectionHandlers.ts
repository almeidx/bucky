import { ipcMain } from "electron";
import { PROVIDER_TEMPLATES } from "../../shared/providers.js";
import type {
  ConnectionId,
  ConnectionMetadata,
  CreateConnectionInput,
  RendererSnapshot,
  SecretPayload,
  UpdateConnectionInput,
} from "../../shared/types.js";
import {
  assertAcceptedHttpWarningForCreate,
  assertAcceptedHttpWarningForUpdate,
  assertAcceptedTlsWarningForCreate,
  assertAcceptedTlsWarningForUpdate,
} from "./ipcConnectionHttpWarnings.js";
import {
  normalizeCreateConnectionInput,
  normalizeUpdateConnectionInput,
} from "./ipcConnectionInputs.js";
import { registerConnectionImportIpc } from "./ipcConnectionImportHandlers.js";

export interface ConnectionIpcHost {
  configStore: {
    upsertConnection(
      input: CreateConnectionInput | UpdateConnectionInput,
    ): Promise<ConnectionMetadata>;
    findConnection(id: ConnectionId): ConnectionMetadata | undefined;
    removeConnection(id: ConnectionId): Promise<void>;
  };
  secretStore: {
    saveSecret(
      connection: ConnectionMetadata,
      secret: SecretPayload,
      options?: { allowPlaintextFallback?: boolean },
    ): Promise<ConnectionMetadata>;
    deleteSecret(connection: ConnectionMetadata): Promise<void>;
  };
  s3: {
    invalidateClientCache(connectionId: ConnectionId): void;
    testConnection(connectionId: ConnectionId): Promise<unknown>;
  };
  broadcast(): Promise<void>;
  snapshot(): Promise<RendererSnapshot>;
}

export function registerConnectionIpc(host: ConnectionIpcHost): void {
  ipcMain.handle("providers", async () => PROVIDER_TEMPLATES);
  ipcMain.handle("connection:create", async (_event, input: unknown) => {
    const normalizedInput = normalizeCreateConnectionInput(input);
    assertAcceptedHttpWarningForCreate(normalizedInput);
    assertAcceptedTlsWarningForCreate(normalizedInput);
    const connection = await host.configStore.upsertConnection(normalizedInput);
    try {
      await host.secretStore.saveSecret(connection, normalizedInput.secret, {
        allowPlaintextFallback: normalizedInput.acceptPlaintextStorage === true,
      });
    } catch (error) {
      try {
        await host.configStore.removeConnection(connection.id);
      } catch (rollbackError) {
        throw new Error(
          `New connection cleanup failed after credential storage was rejected: ${errorMessage(rollbackError)}`,
          { cause: error },
        );
      }
      throw error;
    }
    host.s3.invalidateClientCache(connection.id);
    await host.broadcast();
    return host.snapshot();
  });
  ipcMain.handle("connection:update", async (_event, input: unknown) => {
    const normalizedInput = normalizeUpdateConnectionInput(input);
    const existingConnection = host.configStore.findConnection(normalizedInput.id);
    if (!existingConnection) {
      throw new Error(CONNECTION_NOT_FOUND_ERROR);
    }
    assertAcceptedHttpWarningForUpdate(normalizedInput, existingConnection);
    assertAcceptedTlsWarningForUpdate(normalizedInput, existingConnection);
    const connection = await host.configStore.upsertConnection(normalizedInput);
    if (normalizedInput.secret) {
      await host.secretStore.saveSecret(connection, normalizedInput.secret, {
        allowPlaintextFallback: normalizedInput.acceptPlaintextStorage === true,
      });
    }
    host.s3.invalidateClientCache(connection.id);
    await host.broadcast();
    return host.snapshot();
  });
  ipcMain.handle("connection:remove", async (_event, id: unknown) => {
    const connectionId = normalizeConnectionId(id);
    const connection = host.configStore.findConnection(connectionId);
    await host.configStore.removeConnection(connectionId);
    if (connection) {
      await host.secretStore.deleteSecret(connection);
    }
    host.s3.invalidateClientCache(connectionId);
    await host.broadcast();
    return host.snapshot();
  });
  registerConnectionImportIpc(host);
  ipcMain.handle("connection:test", async (_event, id: unknown) => {
    const result = await host.s3.testConnection(normalizeConnectionId(id));
    await host.broadcast();
    return result;
  });
}

const CONNECTION_NOT_FOUND_ERROR = "Connection not found.";
function normalizeConnectionId(value: unknown): ConnectionId {
  return normalizeRequiredString(value, "Connection id") as ConnectionId;
}

function normalizeRequiredString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} must not be empty.`);
  }
  return trimmed;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
