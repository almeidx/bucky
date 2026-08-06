/* oxlint-disable vitest/require-mock-type-parameters */
import type { SafeStorage } from "electron";
import { describe, expect, it, vi } from "vitest";
import { SecretStore } from "./secretStore.js";
import {
  makeConfigStore,
  makeConnection,
  makeSafeStorage,
  makeSecret,
  storedCiphertext,
} from "./secretStoreTestHarness.js";

describe("SecretStore safeStorage loading", () => {
  it("decrypts and normalizes safeStorage credentials", async () => {
    const secret = { ...makeSecret(), sessionToken: " session-token " };
    const safeStorage = makeSafeStorage({
      decryptStringAsync: vi.fn(async () => ({
        result: JSON.stringify(secret),
        shouldReEncrypt: false,
      })),
    });
    const store = new SecretStore(makeConfigStore(), { safeStorage });
    const connection = {
      ...makeConnection(),
      secretStorage: "safe-storage" as const,
      safeStorageSecret: storedCiphertext(),
    };

    await expect(store.loadSecret(connection)).resolves.toEqual({
      ...makeSecret(),
      sessionToken: "session-token",
    });
    expect(safeStorage.decryptStringAsync).toHaveBeenCalledWith(Buffer.from("encrypted-secret"));
  });

  it("fails closed without decrypting when secure storage is unavailable", async () => {
    const safeStorage = makeSafeStorage({
      isAsyncEncryptionAvailable: vi.fn(async () => false),
    });
    const store = new SecretStore(makeConfigStore(), { safeStorage });

    await expect(
      store.loadSecret({
        ...makeConnection(),
        secretStorage: "safe-storage",
        safeStorageSecret: storedCiphertext(),
      }),
    ).rejects.toThrow("Secure credential storage is unavailable.");
    expect(safeStorage.decryptStringAsync).not.toHaveBeenCalled();
  });

  it("does not trust Linux basic_text ciphertext", async () => {
    const safeStorage = makeSafeStorage({
      getSelectedStorageBackend: vi.fn<SafeStorage["getSelectedStorageBackend"]>(
        () => "basic_text",
      ),
    });
    const store = new SecretStore(makeConfigStore(), { platform: "linux", safeStorage });

    await expect(
      store.loadSecret({
        ...makeConnection(),
        secretStorage: "safe-storage",
        safeStorageSecret: storedCiphertext(),
      }),
    ).rejects.toThrow("Secure credential storage is unavailable.");
    expect(safeStorage.decryptStringAsync).not.toHaveBeenCalled();
  });

  it("normalizes decryption failures without exposing backend details", async () => {
    const safeStorage = makeSafeStorage({
      decryptStringAsync: vi.fn(async () => {
        throw new Error("sensitive backend failure");
      }),
    });
    const store = new SecretStore(makeConfigStore(), { safeStorage });

    await expect(
      store.loadSecret({
        ...makeConnection(),
        secretStorage: "safe-storage",
        safeStorageSecret: storedCiphertext(),
      }),
    ).rejects.toThrow("Stored credentials could not be decrypted.");
  });

  it("fails closed for malformed ciphertext and decrypted payloads", async () => {
    const safeStorage = makeSafeStorage({
      decryptStringAsync: vi.fn(async () => ({
        result: JSON.stringify({ accessKeyId: "missing-secret" }),
        shouldReEncrypt: false,
      })),
    });
    const store = new SecretStore(makeConfigStore(), { safeStorage });

    await expect(
      store.loadSecret({
        ...makeConnection(),
        secretStorage: "safe-storage",
        safeStorageSecret: { version: 1, ciphertext: "not-base64" },
      }),
    ).rejects.toThrow("No stored credentials for this connection.");
    await expect(
      store.loadSecret({
        ...makeConnection(),
        secretStorage: "safe-storage",
        safeStorageSecret: storedCiphertext(),
      }),
    ).rejects.toThrow("Stored credentials could not be decrypted.");
  });

  it("durably replaces ciphertext when Electron requests re-encryption", async () => {
    const connection = {
      ...makeConnection(),
      secretStorage: "safe-storage" as const,
      safeStorageSecret: storedCiphertext(),
    };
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
    const connection = {
      ...makeConnection(),
      secretStorage: "safe-storage" as const,
      safeStorageSecret: storedCiphertext(),
    };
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
    const connection = {
      ...makeConnection(),
      secretStorage: "safe-storage" as const,
      safeStorageSecret: storedCiphertext("old-ciphertext"),
    };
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
