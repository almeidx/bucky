/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { SecretPayload } from "../../shared/types.js";
import { SecretStore } from "./secretStore.js";
import {
  makeConfigStore,
  makeConnection,
  makeSafeStorage,
  makeSecret,
} from "./secretStoreTestHarness.js";

describe("SecretStore", () => {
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

  it("normalizes secret payloads before encrypting", async () => {
    const configStore = makeConfigStore();
    const safeStorage = makeSafeStorage();
    const store = new SecretStore(configStore, { safeStorage });

    const saved = await store.saveSecret(makeConnection(), {
      accessKeyId: " minioadmin ",
      secretAccessKey: " minioadmin ",
      sessionToken: " session-token ",
      sessionExpiresAt: 123,
    } as unknown as SecretPayload);

    const expectedSecret: SecretPayload = {
      accessKeyId: "minioadmin",
      secretAccessKey: "minioadmin",
      sessionToken: "session-token",
    };
    expect(safeStorage.encryptStringAsync).toHaveBeenCalledWith(JSON.stringify(expectedSecret));
    expect(saved.secretStorage).toBe("safe-storage");
    expect(saved.plaintextSecret).toBeUndefined();
  });

  it("normalizes parseable session expiration metadata before encrypting", async () => {
    const safeStorage = makeSafeStorage();
    const store = new SecretStore(makeConfigStore(), { safeStorage });

    await store.saveSecret(makeConnection(), {
      ...makeSecret(),
      sessionToken: " session-token ",
      sessionExpiresAt: " 2026-06-07T00:00:00.000Z ",
    });

    expect(safeStorage.encryptStringAsync).toHaveBeenCalledWith(
      JSON.stringify({
        ...makeSecret(),
        sessionToken: "session-token",
        sessionExpiresAt: "2026-06-07T00:00:00.000Z",
      }),
    );
  });

  it("drops malformed session expiration metadata before plaintext fallback writes", async () => {
    const configStore = makeConfigStore();
    const safeStorage = makeSafeStorage({
      encryptStringAsync: vi.fn(async () => {
        throw new Error("keychain locked");
      }),
    });
    const store = new SecretStore(configStore, { safeStorage });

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

  it("rejects malformed secret payloads before storage writes", async () => {
    const configStore = makeConfigStore();
    const safeStorage = makeSafeStorage();
    const store = new SecretStore(configStore, { safeStorage });

    await expect(
      store.saveSecret(makeConnection(), { accessKeyId: "AKIA_ONLY" } as unknown as SecretPayload),
    ).rejects.toThrow("Stored credentials require string access key ID and secret access key.");

    expect(safeStorage.encryptStringAsync).not.toHaveBeenCalled();
    expect(configStore.patchConnection).not.toHaveBeenCalled();
  });

  it("rejects non-object secret payloads before storage writes", async () => {
    const configStore = makeConfigStore();
    const safeStorage = makeSafeStorage();
    const store = new SecretStore(configStore, { safeStorage });

    await expect(
      store.saveSecret(makeConnection(), [] as unknown as SecretPayload),
    ).rejects.toThrow("Stored credentials require string access key ID and secret access key.");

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
