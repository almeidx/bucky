import { nowIso } from "../shared/model.js";
import type { ConnectionMetadata, SecretPayload, StoredPlaintextSecret } from "../shared/types.js";
import type { ConfigStore } from "./configStore.js";
import { SERVICE_NAME } from "../shared/constants.js";

interface KeytarModule {
  getPassword(service: string, account: string): Promise<string | null>;
  setPassword(service: string, account: string, password: string): Promise<void>;
  deletePassword(service: string, account: string): Promise<boolean>;
}

const MISSING_CREDENTIALS_ERROR = "No stored credentials for this connection.";
const INVALID_SECRET_ERROR =
  "Stored credentials require string access key ID and secret access key.";

export class SecretStore {
  private keytar: KeytarModule | undefined;
  private checked = false;

  constructor(private readonly configStore: ConfigStore) {}

  async isKeyringAvailable(): Promise<boolean> {
    await this.loadKeytar();
    if (!this.keytar) {
      return false;
    }
    const probeAccount = "__probe__";
    try {
      await this.keytar.setPassword(SERVICE_NAME, probeAccount, "ok");
      await this.keytar.deletePassword(SERVICE_NAME, probeAccount);
      return true;
    } catch {
      this.keytar = undefined;
      return false;
    }
  }

  async saveSecret(
    connection: ConnectionMetadata,
    secret: SecretPayload,
  ): Promise<ConnectionMetadata> {
    const normalizedSecret = normalizeSecretPayload(secret);
    if (!normalizedSecret) {
      throw new Error(INVALID_SECRET_ERROR);
    }
    await this.loadKeytar();
    const next = structuredClone(connection);
    if (this.keytar) {
      try {
        await this.keytar.setPassword(
          SERVICE_NAME,
          connection.id,
          JSON.stringify(normalizedSecret),
        );
        next.secretStorage = "keyring";
        next.plaintextSecret = undefined;
      } catch {
        this.keytar = undefined;
        writePlaintextSecret(next, normalizedSecret);
      }
    } else {
      writePlaintextSecret(next, normalizedSecret);
    }
    await this.configStore.patchConnection(next);
    return next;
  }

  async loadSecret(connection: ConnectionMetadata): Promise<SecretPayload> {
    await this.loadKeytar();
    if (connection.secretStorage === "keyring" && this.keytar) {
      const raw = await this.keytar.getPassword(SERVICE_NAME, connection.id);
      if (raw) {
        const secret = parseKeyringSecret(raw);
        if (secret) {
          return secret;
        }
      }
    }
    const secret = normalizePlaintextSecret(connection.plaintextSecret);
    if (secret) {
      return secret;
    }
    throw new Error(MISSING_CREDENTIALS_ERROR);
  }

  async deleteSecret(connection: ConnectionMetadata): Promise<void> {
    await this.loadKeytar();
    if (this.keytar) {
      await this.keytar.deletePassword(SERVICE_NAME, connection.id).catch(() => false);
    }
  }

  private async loadKeytar(): Promise<void> {
    if (this.checked) {
      return;
    }
    this.checked = true;
    try {
      this.keytar = (await import("keytar")) as KeytarModule;
    } catch {
      this.keytar = undefined;
    }
  }
}

function writePlaintextSecret(connection: ConnectionMetadata, secret: SecretPayload): void {
  connection.secretStorage = "plaintext";
  connection.plaintextSecret = {
    ...secret,
    disclosureAcceptedAt: nowIso(),
  };
}

function parseKeyringSecret(raw: string): SecretPayload | undefined {
  try {
    return normalizeSecretPayload(JSON.parse(raw) as unknown);
  } catch {
    return undefined;
  }
}

function normalizePlaintextSecret(value: unknown): SecretPayload | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const disclosure = normalizeTimestamp(
    (value as Partial<StoredPlaintextSecret>).disclosureAcceptedAt,
  );
  if (!disclosure) {
    return undefined;
  }
  return normalizeSecretPayload(value);
}

function normalizeSecretPayload(value: unknown): SecretPayload | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const secret = value as Partial<SecretPayload>;
  const accessKeyId = normalizeNonEmptyString(secret.accessKeyId);
  const secretAccessKey = normalizeNonEmptyString(secret.secretAccessKey);
  if (!accessKeyId || !secretAccessKey) {
    return undefined;
  }
  const sessionToken = normalizeNonEmptyString(secret.sessionToken);
  const sessionExpiresAt = normalizeTimestamp(secret.sessionExpiresAt);
  return {
    accessKeyId,
    secretAccessKey,
    ...(sessionToken ? { sessionToken } : {}),
    ...(sessionExpiresAt ? { sessionExpiresAt } : {}),
  };
}

function normalizeNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function normalizeTimestamp(value: unknown): string | undefined {
  const normalized = normalizeNonEmptyString(value);
  if (!normalized) {
    return undefined;
  }
  const timestamp = Date.parse(normalized);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : undefined;
}
