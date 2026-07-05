/* oxlint-disable vitest/require-mock-type-parameters */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SecretStore } from "./secretStore.js";
import { makeConfigStore, makeConnection, makeSecret } from "./secretStoreTestHarness.js";

const keytarMock = vi.hoisted(() => ({
  getPassword: vi.fn(),
  setPassword: vi.fn(),
  deletePassword: vi.fn(),
}));

vi.mock("keytar", () => keytarMock);

describe("SecretStore plaintext fallback", () => {
  beforeEach(() => {
    keytarMock.getPassword.mockReset();
    keytarMock.setPassword.mockReset();
    keytarMock.deletePassword.mockReset();
  });

  it("falls back to accepted plaintext when keyring writes fail", async () => {
    const configStore = makeConfigStore();
    const secret = makeSecret();
    const store = new SecretStore(configStore);
    keytarMock.setPassword.mockRejectedValue(new Error("keyring locked"));

    const saved = await store.saveSecret(makeConnection(), secret);
    const loaded = await store.loadSecret(saved);

    expect(saved.secretStorage).toBe("plaintext");
    expect(saved.plaintextSecret).toEqual(
      expect.objectContaining({
        accessKeyId: secret.accessKeyId,
        secretAccessKey: secret.secretAccessKey,
        disclosureAcceptedAt: expect.any(String),
      }),
    );
    expect(loaded).toEqual(secret);
  });

  it("uses plaintext fallback when the keyring is unavailable", async () => {
    const configStore = makeConfigStore();
    const secret = makeSecret();
    const store = new SecretStore(configStore);
    keytarMock.setPassword.mockRejectedValue(new Error("secret service unavailable"));

    expect(await store.isKeyringAvailable()).toBe(false);

    const saved = await store.saveSecret(makeConnection(), secret);

    expect(saved.secretStorage).toBe("plaintext");
    expect(saved.plaintextSecret).toEqual(
      expect.objectContaining({
        accessKeyId: secret.accessKeyId,
        secretAccessKey: secret.secretAccessKey,
        disclosureAcceptedAt: expect.any(String),
      }),
    );
    expect(configStore.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        secretStorage: "plaintext",
        plaintextSecret: expect.objectContaining({ accessKeyId: secret.accessKeyId }),
      }),
    );
  });

  it("uses disclosed plaintext fallback when keytar cannot be imported", async () => {
    vi.resetModules();
    vi.doMock("keytar", () => {
      throw new Error("keytar unavailable");
    });
    try {
      const { SecretStore: FreshSecretStore } = await import("./secretStore.js");
      const configStore = makeConfigStore();
      const secret = makeSecret();
      const store = new FreshSecretStore(configStore);

      expect(await store.isKeyringAvailable()).toBe(false);

      const saved = await store.saveSecret(makeConnection(), secret);

      expect(saved.secretStorage).toBe("plaintext");
      expect(saved.plaintextSecret).toEqual(
        expect.objectContaining({
          accessKeyId: secret.accessKeyId,
          secretAccessKey: secret.secretAccessKey,
          disclosureAcceptedAt: expect.any(String),
        }),
      );
      expect(configStore.patchConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          secretStorage: "plaintext",
          plaintextSecret: expect.objectContaining({ secretAccessKey: secret.secretAccessKey }),
        }),
      );
      await expect(store.deleteSecret(saved)).resolves.toBeUndefined();
    } finally {
      vi.doMock("keytar", () => keytarMock);
      vi.resetModules();
    }
  });
});
