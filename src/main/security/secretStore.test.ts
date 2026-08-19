/* oxlint-disable vitest/require-mock-type-parameters */
import type { SafeStorage } from "electron";
import { describe, expect, it, vi } from "vitest";
import { PLAINTEXT_CONSENT_REQUIRED_ERROR } from "../../shared/constants.js";
import type { ConnectionMetadata, SecretPayload } from "../../shared/types.js";
import { SecretStore } from "./secretStore.js";
import { normalizePlaintextSecret } from "./secretStorePlaintext.js";
import {
  legacyKeytar,
  makeConfigStore,
  makeConnection,
  makeSafeStorage,
  makeSecret,
  storedCiphertext,
} from "./secretStoreTestHarness.js";

const MISSING_CREDENTIALS_ERROR = "No stored credentials for this connection.";
const INVALID_SECRET_ERROR =
  "Stored credentials require string access key ID and secret access key.";
const SECURE_STORAGE_UNAVAILABLE_ERROR = "Secure credential storage is unavailable.";
const DECRYPTION_FAILED_ERROR = "Stored credentials could not be decrypted.";
const DISCLOSED_AT = "2026-06-06T00:00:00.000Z";

function safeStorageConnection(
  safeStorageSecret: ConnectionMetadata["safeStorageSecret"] = storedCiphertext(),
): ConnectionMetadata {
  return { ...makeConnection(), secretStorage: "safe-storage", safeStorageSecret };
}

function keyringConnection(
  plaintextSecret: ConnectionMetadata["plaintextSecret"],
): ConnectionMetadata {
  return { ...makeConnection(), secretStorage: "keyring", plaintextSecret };
}

function throwingEncrypt() {
  return vi.fn(async () => {
    throw new Error("keychain locked");
  });
}

describe("SecretStore saving", () => {
  it("persists secrets with async safeStorage even when plaintext is allowed", async () => {
    const configStore = makeConfigStore();
    const secret = makeSecret();
    const safeStorage = makeSafeStorage({
      encryptStringAsync: vi.fn(async () => Buffer.from("ciphertext")),
      decryptStringAsync: vi.fn(async () => ({
        result: JSON.stringify(secret),
        shouldReEncrypt: false,
      })),
    });
    const store = new SecretStore(configStore, { safeStorage });

    const saved = await store.saveSecret(makeConnection(), secret, {
      allowPlaintextFallback: true,
    });
    const loaded = await store.loadSecret(saved);

    expect(safeStorage.encryptStringAsync).toHaveBeenCalledWith(JSON.stringify(secret));
    expect(configStore.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        secretStorage: "safe-storage",
        safeStorageSecret: {
          version: 1,
          ciphertext: Buffer.from("ciphertext").toString("base64"),
        },
        plaintextSecret: undefined,
      }),
    );
    expect(saved.secretStorage).toBe("safe-storage");
    expect(loaded).toEqual(secret);
  });

  it.each([
    {
      name: "trims credential strings and drops non-string expirations",
      secret: {
        accessKeyId: " minioadmin ",
        secretAccessKey: " minioadmin ",
        sessionToken: " session-token ",
        sessionExpiresAt: 123,
      },
      expected: {
        accessKeyId: "minioadmin",
        secretAccessKey: "minioadmin",
        sessionToken: "session-token",
      },
    },
    {
      name: "normalizes parseable session expiration metadata",
      secret: {
        ...makeSecret(),
        sessionToken: " session-token ",
        sessionExpiresAt: " 2026-06-07T00:00:00.000Z ",
      },
      expected: {
        ...makeSecret(),
        sessionToken: "session-token",
        sessionExpiresAt: "2026-06-07T00:00:00.000Z",
      },
    },
  ])("$name before encrypting", async ({ secret, expected }) => {
    const safeStorage = makeSafeStorage();
    const store = new SecretStore(makeConfigStore(), { safeStorage });

    const saved = await store.saveSecret(makeConnection(), secret as unknown as SecretPayload);

    expect(safeStorage.encryptStringAsync).toHaveBeenCalledWith(
      JSON.stringify(expected as SecretPayload),
    );
    expect(saved.secretStorage).toBe("safe-storage");
    expect(saved.plaintextSecret).toBeUndefined();
  });

  it.each([
    { name: "malformed", secret: { accessKeyId: "AKIA_ONLY" } },
    { name: "non-object", secret: [] },
  ])("rejects $name secret payloads before storage writes", async ({ secret }) => {
    const configStore = makeConfigStore();
    const safeStorage = makeSafeStorage();
    const store = new SecretStore(configStore, { safeStorage });

    await expect(
      store.saveSecret(makeConnection(), secret as unknown as SecretPayload),
    ).rejects.toThrow(INVALID_SECRET_ERROR);

    expect(safeStorage.encryptStringAsync).not.toHaveBeenCalled();
    expect(configStore.patchConnection).not.toHaveBeenCalled();
  });

  it("reports async safeStorage availability", async () => {
    const safeStorage = makeSafeStorage();
    const store = new SecretStore(makeConfigStore(), { safeStorage });

    await expect(store.isSecureStorageAvailable()).resolves.toBe(true);
    expect(safeStorage.isAsyncEncryptionAvailable).toHaveBeenCalledOnce();
  });
});

describe("SecretStore plaintext fallback consent", () => {
  it("rejects encryption failures without plaintext consent", async () => {
    const configStore = makeConfigStore();
    const store = new SecretStore(configStore, {
      safeStorage: makeSafeStorage({ encryptStringAsync: throwingEncrypt() }),
    });

    await expect(store.saveSecret(makeConnection(), makeSecret())).rejects.toThrow(
      PLAINTEXT_CONSENT_REQUIRED_ERROR,
    );

    expect(configStore.patchConnection).not.toHaveBeenCalled();
  });

  it("retries safeStorage after an unconsented encryption failure", async () => {
    const configStore = makeConfigStore();
    const connection = makeConnection();
    const secret = makeSecret();
    const safeStorage = makeSafeStorage({
      encryptStringAsync: vi
        .fn<SafeStorage["encryptStringAsync"]>()
        .mockRejectedValueOnce(new Error("keychain locked"))
        .mockResolvedValueOnce(Buffer.from("ciphertext")),
    });
    const store = new SecretStore(configStore, { safeStorage });

    await expect(store.saveSecret(connection, secret)).rejects.toThrow(
      PLAINTEXT_CONSENT_REQUIRED_ERROR,
    );
    const saved = await store.saveSecret(connection, secret);

    expect(safeStorage.encryptStringAsync).toHaveBeenCalledTimes(2);
    expect(saved).toEqual(
      expect.objectContaining({
        secretStorage: "safe-storage",
        safeStorageSecret: expect.objectContaining({ version: 1 }),
        plaintextSecret: undefined,
      }),
    );
    expect(configStore.patchConnection).toHaveBeenCalledTimes(1);
  });

  it("falls back to plaintext after explicit consent when encryption fails", async () => {
    const secret = makeSecret();
    const store = new SecretStore(makeConfigStore(), {
      safeStorage: makeSafeStorage({ encryptStringAsync: throwingEncrypt() }),
    });

    const saved = await store.saveSecret(makeConnection(), secret, {
      allowPlaintextFallback: true,
    });
    const loaded = await store.loadSecret(saved);

    expect(saved.secretStorage).toBe("plaintext");
    expect(saved.safeStorageSecret).toBeUndefined();
    expect(saved.plaintextSecret).toEqual(
      expect.objectContaining({
        accessKeyId: secret.accessKeyId,
        secretAccessKey: secret.secretAccessKey,
        disclosureAcceptedAt: expect.any(String),
      }),
    );
    expect(loaded).toEqual(secret);
  });

  it("drops malformed session expiration metadata before plaintext fallback writes", async () => {
    const store = new SecretStore(makeConfigStore(), {
      safeStorage: makeSafeStorage({ encryptStringAsync: throwingEncrypt() }),
    });

    const saved = await store.saveSecret(
      makeConnection(),
      {
        ...makeSecret(),
        sessionToken: "session-token",
        sessionExpiresAt: "not-a-date",
      },
      { allowPlaintextFallback: true },
    );

    expect(saved.secretStorage).toBe("plaintext");
    expect(saved.safeStorageSecret).toBeUndefined();
    expect(saved.plaintextSecret).toEqual(
      expect.objectContaining({
        accessKeyId: "minioadmin",
        secretAccessKey: "minioadmin",
        sessionToken: "session-token",
        disclosureAcceptedAt: expect.any(String),
      }),
    );
    expect(saved.plaintextSecret?.sessionExpiresAt).toBeUndefined();
  });

  const insecureConfigurations: {
    name: string;
    platform?: NodeJS.Platform;
    createSafeStorage: () => SafeStorage | null;
  }[] = [
    {
      name: "async encryption is unavailable",
      createSafeStorage: () =>
        makeSafeStorage({ isAsyncEncryptionAvailable: vi.fn(async () => false) }),
    },
    {
      name: "the Linux basic_text backend is selected",
      platform: "linux",
      createSafeStorage: () =>
        makeSafeStorage({
          getSelectedStorageBackend: vi.fn<SafeStorage["getSelectedStorageBackend"]>(
            () => "basic_text",
          ),
        }),
    },
    {
      name: "the Linux unknown backend is selected",
      platform: "linux",
      createSafeStorage: () =>
        makeSafeStorage({
          getSelectedStorageBackend: vi.fn<SafeStorage["getSelectedStorageBackend"]>(
            () => "unknown",
          ),
        }),
    },
    { name: "the safeStorage module is missing", createSafeStorage: () => null },
  ];

  it.each(insecureConfigurations)(
    "requires disclosed plaintext when $name",
    async ({ platform, createSafeStorage }) => {
      const configStore = makeConfigStore();
      const safeStorage = createSafeStorage();
      const store = new SecretStore(configStore, { platform, safeStorage });
      // The "module is missing" row has no safeStorage at all; stand in a spy so
      // every row asserts the same thing.
      const encryptStringAsync = safeStorage?.encryptStringAsync ?? vi.fn();

      await expect(store.isSecureStorageAvailable()).resolves.toBe(false);
      await expect(store.saveSecret(makeConnection(), makeSecret())).rejects.toThrow(
        PLAINTEXT_CONSENT_REQUIRED_ERROR,
      );

      expect(encryptStringAsync).not.toHaveBeenCalled();
      expect(configStore.patchConnection).not.toHaveBeenCalled();

      const secret = makeSecret();
      const saved = await store.saveSecret(makeConnection(), secret, {
        allowPlaintextFallback: true,
      });

      expect(saved.secretStorage).toBe("plaintext");
      expect(saved.plaintextSecret).toEqual(
        expect.objectContaining({
          accessKeyId: secret.accessKeyId,
          secretAccessKey: secret.secretAccessKey,
          disclosureAcceptedAt: expect.any(String),
        }),
      );
      expect(Number.isNaN(Date.parse(saved.plaintextSecret?.disclosureAcceptedAt ?? ""))).toBe(
        false,
      );
    },
  );

  it("allows a recognized Linux secret-store backend", async () => {
    const safeStorage = makeSafeStorage({
      getSelectedStorageBackend: vi.fn<SafeStorage["getSelectedStorageBackend"]>(() => "kwallet6"),
    });
    const store = new SecretStore(makeConfigStore(), { platform: "linux", safeStorage });

    await expect(store.isSecureStorageAvailable()).resolves.toBe(true);
  });
});

describe("SecretStore safeStorage loading", () => {
  it("decrypts and normalizes safeStorage credentials", async () => {
    const stored = {
      accessKeyId: " minioadmin ",
      secretAccessKey: " minioadmin ",
      sessionToken: " session-token ",
      sessionExpiresAt: " 2026-06-07T00:00:00.000Z ",
    };
    const safeStorage = makeSafeStorage({
      decryptStringAsync: vi.fn(async () => ({
        result: JSON.stringify(stored),
        shouldReEncrypt: false,
      })),
    });
    const store = new SecretStore(makeConfigStore(), { safeStorage });

    await expect(store.loadSecret(safeStorageConnection())).resolves.toEqual({
      ...makeSecret(),
      sessionToken: "session-token",
      sessionExpiresAt: "2026-06-07T00:00:00.000Z",
    });
    expect(safeStorage.decryptStringAsync).toHaveBeenCalledWith(Buffer.from("encrypted-secret"));
  });

  it.each([
    {
      name: "secure storage is unavailable",
      platform: undefined,
      overrides: { isAsyncEncryptionAvailable: vi.fn(async () => false) },
    },
    {
      name: "the Linux basic_text backend is selected",
      platform: "linux" as NodeJS.Platform,
      overrides: {
        getSelectedStorageBackend: vi.fn<SafeStorage["getSelectedStorageBackend"]>(
          () => "basic_text",
        ),
      },
    },
  ])("fails closed without decrypting when $name", async ({ platform, overrides }) => {
    const safeStorage = makeSafeStorage(overrides);
    const store = new SecretStore(makeConfigStore(), { platform, safeStorage });

    await expect(store.loadSecret(safeStorageConnection())).rejects.toThrow(
      SECURE_STORAGE_UNAVAILABLE_ERROR,
    );
    expect(safeStorage.decryptStringAsync).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "the backend throws",
      decryptStringAsync: vi.fn(async () => {
        throw new Error("sensitive backend failure");
      }),
      safeStorageSecret: storedCiphertext(),
      error: DECRYPTION_FAILED_ERROR,
    },
    {
      name: "the decrypted payload is malformed",
      decryptStringAsync: vi.fn(async () => ({
        result: JSON.stringify({ accessKeyId: "missing-secret" }),
        shouldReEncrypt: false,
      })),
      safeStorageSecret: storedCiphertext(),
      error: DECRYPTION_FAILED_ERROR,
    },
    {
      name: "the stored ciphertext is malformed",
      decryptStringAsync: vi.fn(async () => ({
        result: JSON.stringify(makeSecret()),
        shouldReEncrypt: false,
      })),
      safeStorageSecret: { version: 1 as const, ciphertext: "not-base64" },
      error: MISSING_CREDENTIALS_ERROR,
    },
  ])("fails closed when $name", async ({ decryptStringAsync, safeStorageSecret, error }) => {
    const store = new SecretStore(makeConfigStore(), {
      safeStorage: makeSafeStorage({ decryptStringAsync }),
    });

    await expect(store.loadSecret(safeStorageConnection(safeStorageSecret))).rejects.toThrow(error);
  });

  it("durably replaces ciphertext when Electron requests re-encryption", async () => {
    const connection = safeStorageConnection();
    const configStore = makeConfigStore(connection);
    const safeStorage = makeSafeStorage({
      decryptStringAsync: vi.fn(async () => ({
        result: JSON.stringify(makeSecret()),
        shouldReEncrypt: true,
      })),
      encryptStringAsync: vi.fn(async () => Buffer.from("rotated-ciphertext")),
    });
    const store = new SecretStore(configStore, { safeStorage });

    await expect(store.loadSecret(connection)).resolves.toEqual(makeSecret());

    expect(configStore.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        secretStorage: "safe-storage",
        safeStorageSecret: {
          version: 1,
          ciphertext: Buffer.from("rotated-ciphertext").toString("base64"),
        },
      }),
    );
  });

  it("keeps successfully decrypted credentials usable when re-encryption persistence fails", async () => {
    const connection = safeStorageConnection();
    const configStore = makeConfigStore(connection);
    vi.mocked(configStore.patchConnection).mockRejectedValueOnce(new Error("disk full"));
    const safeStorage = makeSafeStorage({
      decryptStringAsync: vi.fn(async () => ({
        result: JSON.stringify(makeSecret()),
        shouldReEncrypt: true,
      })),
    });
    const store = new SecretStore(configStore, { safeStorage });

    await expect(store.loadSecret(connection)).resolves.toEqual(makeSecret());
  });

  it("does not let stale key-rotation work overwrite newer ciphertext", async () => {
    const connection = safeStorageConnection(storedCiphertext("old-ciphertext"));
    const configStore = makeConfigStore({
      ...connection,
      safeStorageSecret: storedCiphertext("newer-ciphertext"),
    });
    const safeStorage = makeSafeStorage({
      decryptStringAsync: vi.fn(async () => ({
        result: JSON.stringify(makeSecret()),
        shouldReEncrypt: true,
      })),
    });
    const store = new SecretStore(configStore, { safeStorage });

    await expect(store.loadSecret(connection)).resolves.toEqual(makeSecret());

    expect(configStore.patchConnection).not.toHaveBeenCalled();
  });

  it("tolerates legacy cleanup failures during connection deletion", async () => {
    const keytar = {
      getPassword: vi.fn(async () => null),
      deletePassword: vi.fn(async () => {
        throw new Error("keyring unavailable");
      }),
    };
    const store = new SecretStore(makeConfigStore(), {
      loadKeytar: async () => keytar,
      safeStorage: makeSafeStorage(),
    });

    await expect(store.deleteSecret(makeConnection())).resolves.toBeUndefined();
    expect(keytar.deletePassword).toHaveBeenCalledOnce();
  });
});

describe("SecretStore plaintext fallback loading", () => {
  it.each([
    { name: "legacy keytar entries are missing", password: null, secret: makeSecret() },
    {
      name: "legacy keytar payloads are malformed",
      password: "{not-json",
      secret: {
        ...makeSecret(),
        sessionToken: "session-token",
        sessionExpiresAt: "2026-06-07T00:00:00.000Z",
      } as SecretPayload,
    },
  ])("loads disclosed plaintext when $name", async ({ password, secret }) => {
    const keytar = legacyKeytar(password);
    const store = new SecretStore(makeConfigStore(), {
      loadKeytar: async () => keytar,
      safeStorage: null,
    });

    await expect(
      store.loadSecret(keyringConnection({ ...secret, disclosureAcceptedAt: DISCLOSED_AT })),
    ).resolves.toEqual(secret);
  });

  const failClosedCases: {
    name: string;
    loadKeytar: () => Promise<ReturnType<typeof legacyKeytar> | undefined>;
    plaintextSecret: ConnectionMetadata["plaintextSecret"];
  }[] = [
    {
      name: "the disclosed plaintext secret is malformed",
      loadKeytar: async () => legacyKeytar(JSON.stringify({ accessKeyId: "missing-secret" })),
      plaintextSecret: {
        accessKeyId: "AKIA_MALFORMED",
        disclosureAcceptedAt: DISCLOSED_AT,
      } as ConnectionMetadata["plaintextSecret"],
    },
    {
      name: "the plaintext disclosure timestamp is unparseable",
      loadKeytar: async () => legacyKeytar(JSON.stringify({ accessKeyId: "missing-secret" })),
      plaintextSecret: { ...makeSecret(), disclosureAcceptedAt: "not-a-date" },
    },
    {
      name: "neither legacy keytar nor plaintext material is available",
      loadKeytar: async () => undefined,
      plaintextSecret: undefined,
    },
  ];

  it.each(failClosedCases)("fails closed when $name", async ({ loadKeytar, plaintextSecret }) => {
    const store = new SecretStore(makeConfigStore(), { loadKeytar, safeStorage: null });

    await expect(store.loadSecret(keyringConnection(plaintextSecret))).rejects.toThrow(
      MISSING_CREDENTIALS_ERROR,
    );
  });

  it("loads normalized disclosed plaintext secrets without returning disclosure metadata", () => {
    expect(
      normalizePlaintextSecret({
        accessKeyId: " minioadmin ",
        secretAccessKey: " minioadmin ",
        sessionToken: " token ",
        sessionExpiresAt: "not-a-date",
        disclosureAcceptedAt: " 2026-06-06T00:00:00.000Z ",
      }),
    ).toEqual({
      accessKeyId: "minioadmin",
      secretAccessKey: "minioadmin",
      sessionToken: "token",
    });
  });
});
