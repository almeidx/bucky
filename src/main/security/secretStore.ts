import type { ConnectionMetadata, SecretPayload } from "../../shared/types.js";
import type { ConfigStore } from "../config/configStore.js";
import { PLAINTEXT_CONSENT_REQUIRED_ERROR, SERVICE_NAME } from "../../shared/constants.js";
import { normalizeSecretPayload } from "./secretPayloadNormalization.js";
import {
  normalizePlaintextSecret,
  parseKeyringSecret,
  writePlaintextSecret,
} from "./secretStorePlaintext.js";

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
    options?: { allowPlaintextFallback?: boolean },
  ): Promise<ConnectionMetadata> {
    const normalizedSecret = normalizeSecretPayload(secret);
    if (!normalizedSecret) {
      throw new Error(INVALID_SECRET_ERROR);
    }
    await this.loadKeytar();
    const next = structuredClone(connection);
    let disableKeytarAfterSave = false;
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
        this.writePlaintextFallback(next, normalizedSecret, options);
        disableKeytarAfterSave = true;
      }
    } else {
      this.writePlaintextFallback(next, normalizedSecret, options);
    }
    await this.configStore.patchConnection(next);
    if (disableKeytarAfterSave) {
      this.keytar = undefined;
    }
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

  private writePlaintextFallback(
    connection: ConnectionMetadata,
    secret: SecretPayload,
    options: { allowPlaintextFallback?: boolean } | undefined,
  ): void {
    if (options?.allowPlaintextFallback !== true) {
      throw new Error(PLAINTEXT_CONSENT_REQUIRED_ERROR);
    }
    writePlaintextSecret(connection, secret);
  }
}
