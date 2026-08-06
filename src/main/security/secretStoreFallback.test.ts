/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { SafeStorage } from "electron";
import { PLAINTEXT_CONSENT_REQUIRED_ERROR } from "../../shared/constants.js";
import { SecretStore } from "./secretStore.js";
import {
  makeConfigStore,
  makeConnection,
  makeSafeStorage,
  makeSecret,
} from "./secretStoreTestHarness.js";

describe("SecretStore plaintext fallback", () => {
  it("rejects encryption failures without plaintext consent", async () => {
    const configStore = makeConfigStore();
    const safeStorage = makeSafeStorage({
      encryptStringAsync: vi.fn(async () => {
        throw new Error("keychain locked");
      }),
    });
    const store = new SecretStore(configStore, { safeStorage });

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
    const configStore = makeConfigStore();
    const secret = makeSecret();
    const safeStorage = makeSafeStorage({
      encryptStringAsync: vi.fn(async () => {
        throw new Error("keychain locked");
      }),
    });
    const store = new SecretStore(configStore, { safeStorage });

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

  it("rejects unavailable async encryption without consent and writes nothing", async () => {
    const configStore = makeConfigStore();
    const safeStorage = makeSafeStorage({
      isAsyncEncryptionAvailable: vi.fn(async () => false),
    });
    const store = new SecretStore(configStore, { safeStorage });

    await expect(store.isSecureStorageAvailable()).resolves.toBe(false);
    await expect(store.saveSecret(makeConnection(), makeSecret())).rejects.toThrow(
      PLAINTEXT_CONSENT_REQUIRED_ERROR,
    );

    expect(safeStorage.encryptStringAsync).not.toHaveBeenCalled();
    expect(configStore.patchConnection).not.toHaveBeenCalled();
  });

  it("uses disclosed plaintext fallback when async encryption is unavailable", async () => {
    const configStore = makeConfigStore();
    const secret = makeSecret();
    const safeStorage = makeSafeStorage({
      isAsyncEncryptionAvailable: vi.fn(async () => false),
    });
    const store = new SecretStore(configStore, { safeStorage });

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
    expect(Number.isNaN(Date.parse(saved.plaintextSecret?.disclosureAcceptedAt ?? ""))).toBe(false);
  });

  it.each(["basic_text", "unknown"] as const)(
    "treats the Linux %s backend as insecure",
    async (backend) => {
      const configStore = makeConfigStore();
      const safeStorage = makeSafeStorage({
        getSelectedStorageBackend: vi.fn<SafeStorage["getSelectedStorageBackend"]>(() => backend),
      });
      const store = new SecretStore(configStore, { platform: "linux", safeStorage });

      await expect(store.isSecureStorageAvailable()).resolves.toBe(false);
      await expect(store.saveSecret(makeConnection(), makeSecret())).rejects.toThrow(
        PLAINTEXT_CONSENT_REQUIRED_ERROR,
      );

      expect(safeStorage.encryptStringAsync).not.toHaveBeenCalled();
      expect(configStore.patchConnection).not.toHaveBeenCalled();
    },
  );

  it("allows a recognized Linux secret-store backend", async () => {
    const safeStorage = makeSafeStorage({
      getSelectedStorageBackend: vi.fn<SafeStorage["getSelectedStorageBackend"]>(() => "kwallet6"),
    });
    const store = new SecretStore(makeConfigStore(), { platform: "linux", safeStorage });

    await expect(store.isSecureStorageAvailable()).resolves.toBe(true);
  });

  it("requires disclosed plaintext when the safeStorage module is unavailable", async () => {
    const configStore = makeConfigStore();
    const store = new SecretStore(configStore, { safeStorage: null });

    await expect(store.isSecureStorageAvailable()).resolves.toBe(false);
    await expect(store.saveSecret(makeConnection(), makeSecret())).rejects.toThrow(
      PLAINTEXT_CONSENT_REQUIRED_ERROR,
    );

    const saved = await store.saveSecret(makeConnection(), makeSecret(), {
      allowPlaintextFallback: true,
    });
    expect(saved.secretStorage).toBe("plaintext");
  });
});
