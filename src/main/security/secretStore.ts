import { type SafeStorage } from "electron";
import { PLAINTEXT_CONSENT_REQUIRED_ERROR, SERVICE_NAME } from "../../shared/constants.js";
import { nowIso } from "../../shared/model.js";
import {
  type ConnectionMetadata,
  type SecretPayload,
  type StoredPlaintextSecret,
} from "../../shared/types.js";
import { type ConfigStore } from "../config/configStore.js";
import {
  decodeSafeStorageCiphertext,
  encodeSafeStorageCiphertext,
} from "./safeStorageCiphertext.js";
import {
  normalizeCredentialTimestamp,
  normalizeSecretPayload,
} from "./secretPayloadNormalization.js";

interface KeytarModule {
  getPassword(service: string, account: string): Promise<string | null>;
  deletePassword(service: string, account: string): Promise<boolean>;
}

type SafeStorageModule = Pick<
  SafeStorage,
  | "decryptStringAsync"
  | "encryptStringAsync"
  | "getSelectedStorageBackend"
  | "isAsyncEncryptionAvailable"
>;

interface SecretStoreOptions {
  safeStorage?: SafeStorageModule | null;
  platform?: NodeJS.Platform;
  loadKeytar?: () => Promise<KeytarModule | undefined>;
}

const MISSING_CREDENTIALS_ERROR = "No stored credentials for this connection.";
const INVALID_SECRET_ERROR =
  "Stored credentials require string access key ID and secret access key.";
const SECURE_STORAGE_UNAVAILABLE_ERROR = "Secure credential storage is unavailable.";
const DECRYPTION_FAILED_ERROR = "Stored credentials could not be decrypted.";
const SECURE_LINUX_BACKENDS = new Set(["gnome_libsecret", "kwallet", "kwallet5", "kwallet6"]);

export class SecretStore {
  private safeStorageLoad: Promise<SafeStorageModule | undefined> | undefined;
  private keytarLoad: Promise<KeytarModule | undefined> | undefined;
  private readonly legacyLoads = new Map<string, Promise<SecretPayload | undefined>>();

  constructor(
    private readonly configStore: ConfigStore,
    private readonly options: SecretStoreOptions = {},
  ) {}

  async isSecureStorageAvailable(): Promise<boolean> {
    return Boolean(await this.getSecureSafeStorage());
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
    const encryptedSecret = await this.encryptSecret(normalizedSecret);
    const next = structuredClone(connection);
    if (encryptedSecret) {
      next.secretStorage = "safe-storage";
      next.safeStorageSecret = encryptedSecret;
      next.plaintextSecret = undefined;
      await this.configStore.patchConnection(next);
      if (connection.secretStorage === "keyring") {
        await this.deleteLegacyCredential(connection.id);
      }
      return next;
    }
    this.writePlaintextFallback(next, normalizedSecret, options);
    await this.configStore.patchConnection(next);
    return next;
  }

  async loadSecret(connection: ConnectionMetadata): Promise<SecretPayload> {
    if (connection.secretStorage === "safe-storage") {
      return this.loadSafeStorageSecret(connection);
    }
    if (connection.secretStorage === "keyring") {
      const legacySecret = await this.loadLegacySecret(connection);
      if (legacySecret) {
        return legacySecret;
      }
    }
    const secret = normalizePlaintextSecret(connection.plaintextSecret);
    if (secret) {
      return secret;
    }
    throw new Error(MISSING_CREDENTIALS_ERROR);
  }

  async deleteSecret(connection: ConnectionMetadata): Promise<void> {
    await this.deleteLegacyCredential(connection.id);
  }

  private async encryptSecret(secret: SecretPayload) {
    const safeStorage = await this.getSecureSafeStorage();
    if (!safeStorage) {
      return undefined;
    }
    try {
      const ciphertext = await safeStorage.encryptStringAsync(JSON.stringify(secret));
      if (!ciphertext.length) {
        return undefined;
      }
      return encodeSafeStorageCiphertext(ciphertext);
    } catch {
      return undefined;
    }
  }

  private async loadSafeStorageSecret(connection: ConnectionMetadata): Promise<SecretPayload> {
    const encrypted = decodeSafeStorageCiphertext(connection.safeStorageSecret);
    if (!encrypted) {
      throw new Error(MISSING_CREDENTIALS_ERROR);
    }
    const safeStorage = await this.getSecureSafeStorage();
    if (!safeStorage) {
      throw new Error(SECURE_STORAGE_UNAVAILABLE_ERROR);
    }
    let decrypted: Awaited<ReturnType<SafeStorageModule["decryptStringAsync"]>>;
    try {
      decrypted = await safeStorage.decryptStringAsync(encrypted);
    } catch {
      throw new Error(DECRYPTION_FAILED_ERROR);
    }
    const secret = parseKeyringSecret(decrypted.result);
    if (!secret) {
      throw new Error(DECRYPTION_FAILED_ERROR);
    }
    if (decrypted.shouldReEncrypt) {
      await this.refreshCiphertext(connection, decrypted.result, safeStorage).catch(
        () => undefined,
      );
    }
    return secret;
  }

  private async refreshCiphertext(
    connection: ConnectionMetadata,
    serializedSecret: string,
    safeStorage: SafeStorageModule,
  ): Promise<void> {
    const ciphertext = await safeStorage.encryptStringAsync(serializedSecret);
    if (!ciphertext.length) {
      return;
    }
    const current = this.configStore.findConnection(connection.id);
    if (!current || !hasSameSafeStorageSecret(current, connection)) {
      return;
    }
    await this.configStore.patchConnection({
      ...current,
      secretStorage: "safe-storage",
      safeStorageSecret: encodeSafeStorageCiphertext(ciphertext),
      plaintextSecret: undefined,
    });
  }

  private async loadLegacySecret(
    connection: ConnectionMetadata,
  ): Promise<SecretPayload | undefined> {
    const current = this.legacyLoads.get(connection.id);
    if (current) {
      return current;
    }
    const pending = this.readAndMigrateLegacySecret(connection);
    this.legacyLoads.set(connection.id, pending);
    try {
      return await pending;
    } finally {
      if (this.legacyLoads.get(connection.id) === pending) {
        this.legacyLoads.delete(connection.id);
      }
    }
  }

  private async readAndMigrateLegacySecret(
    connection: ConnectionMetadata,
  ): Promise<SecretPayload | undefined> {
    const keytar = await this.loadKeytar();
    if (!keytar) {
      return undefined;
    }
    let raw: string | null;
    try {
      raw = await keytar.getPassword(SERVICE_NAME, connection.id);
    } catch {
      return undefined;
    }
    if (!raw) {
      return undefined;
    }
    const secret = parseKeyringSecret(raw);
    if (!secret) {
      return undefined;
    }
    await this.migrateLegacySecret(connection, secret).catch(() => undefined);
    return secret;
  }

  private async migrateLegacySecret(
    connection: ConnectionMetadata,
    secret: SecretPayload,
  ): Promise<void> {
    const encryptedSecret = await this.encryptSecret(secret);
    if (!encryptedSecret) {
      return;
    }
    const current = this.configStore.findConnection(connection.id);
    if (!current || current.secretStorage !== "keyring") {
      return;
    }
    const migrated: ConnectionMetadata = {
      ...current,
      secretStorage: "safe-storage",
      safeStorageSecret: encryptedSecret,
      plaintextSecret: undefined,
    };
    await this.configStore.patchConnection(migrated);
    await this.deleteLegacyCredential(connection.id);
  }

  private async getSecureSafeStorage(): Promise<SafeStorageModule | undefined> {
    const safeStorage = await this.loadSafeStorage();
    if (!safeStorage) {
      return undefined;
    }
    try {
      if (!(await safeStorage.isAsyncEncryptionAvailable())) {
        return undefined;
      }
      if (this.platform() === "linux") {
        const backend = safeStorage.getSelectedStorageBackend();
        if (!SECURE_LINUX_BACKENDS.has(backend)) {
          return undefined;
        }
      }
      return safeStorage;
    } catch {
      return undefined;
    }
  }

  private async loadSafeStorage(): Promise<SafeStorageModule | undefined> {
    if (!this.safeStorageLoad) {
      this.safeStorageLoad = this.resolveSafeStorage();
    }
    return this.safeStorageLoad;
  }

  private async resolveSafeStorage(): Promise<SafeStorageModule | undefined> {
    if (Object.hasOwn(this.options, "safeStorage")) {
      return this.options.safeStorage ?? undefined;
    }
    try {
      return (await import("electron")).safeStorage;
    } catch {
      return undefined;
    }
  }

  private async loadKeytar(): Promise<KeytarModule | undefined> {
    if (!this.keytarLoad) {
      this.keytarLoad = this.resolveKeytar();
    }
    return this.keytarLoad;
  }

  private async resolveKeytar(): Promise<KeytarModule | undefined> {
    if (this.options.loadKeytar) {
      return this.options.loadKeytar().catch(() => undefined);
    }
    try {
      // Transitional read/delete-only support for connections saved before safeStorage.
      return (await import("keytar")) as KeytarModule;
    } catch {
      return undefined;
    }
  }

  private async deleteLegacyCredential(connectionId: string): Promise<void> {
    const keytar = await this.loadKeytar();
    if (keytar) {
      await keytar.deletePassword(SERVICE_NAME, connectionId).catch(() => false);
    }
  }

  private platform(): NodeJS.Platform {
    return this.options.platform ?? process.platform;
  }

  private writePlaintextFallback(
    connection: ConnectionMetadata,
    secret: SecretPayload,
    options: { allowPlaintextFallback?: boolean } | undefined,
  ): void {
    if (options?.allowPlaintextFallback !== true) {
      throw new Error(PLAINTEXT_CONSENT_REQUIRED_ERROR);
    }
    connection.safeStorageSecret = undefined;
    writePlaintextSecret(connection, secret);
  }
}

function hasSameSafeStorageSecret(left: ConnectionMetadata, right: ConnectionMetadata): boolean {
  return (
    left.secretStorage === "safe-storage" &&
    right.secretStorage === "safe-storage" &&
    left.safeStorageSecret?.version === right.safeStorageSecret?.version &&
    left.safeStorageSecret?.ciphertext === right.safeStorageSecret?.ciphertext
  );
}

export function writePlaintextSecret(connection: ConnectionMetadata, secret: SecretPayload): void {
  connection.secretStorage = "plaintext";
  connection.plaintextSecret = {
    ...secret,
    disclosureAcceptedAt: nowIso(),
  };
}

export function parseKeyringSecret(raw: string): SecretPayload | undefined {
  try {
    return normalizeSecretPayload(JSON.parse(raw) as unknown);
  } catch {
    return undefined;
  }
}

export function normalizePlaintextSecret(value: unknown): SecretPayload | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const disclosure = normalizeCredentialTimestamp(
    (value as Partial<StoredPlaintextSecret>).disclosureAcceptedAt,
  );
  if (!disclosure) {
    return undefined;
  }
  return normalizeSecretPayload(value);
}
