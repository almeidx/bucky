/* oxlint-disable vitest/require-mock-type-parameters */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PLAINTEXT_CONSENT_REQUIRED_ERROR } from "../../shared/constants.js";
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

  it("rejects keyring write failures without plaintext consent", async () => {
    const configStore = makeConfigStore();
    const store = new SecretStore(configStore);
    keytarMock.setPassword.mockRejectedValue(new Error("keyring locked"));

    await expect(store.saveSecret(makeConnection(), makeSecret())).rejects.toThrow(
      PLAINTEXT_CONSENT_REQUIRED_ERROR,
    );

    expect(configStore.patchConnection).not.toHaveBeenCalled();
  });

  it("retries a recovered keyring after an unconsented write failure", async () => {
    const configStore = makeConfigStore();
    const connection = makeConnection();
    const secret = makeSecret();
    const store = new SecretStore(configStore);
    keytarMock.setPassword
      .mockRejectedValueOnce(new Error("keyring locked"))
      .mockResolvedValueOnce(undefined);

    await expect(store.saveSecret(connection, secret)).rejects.toThrow(
      PLAINTEXT_CONSENT_REQUIRED_ERROR,
    );
    const saved = await store.saveSecret(connection, secret);

    expect(keytarMock.setPassword).toHaveBeenCalledTimes(2);
    expect(saved).toEqual(
      expect.objectContaining({
        secretStorage: "keyring",
        plaintextSecret: undefined,
      }),
    );
    expect(configStore.patchConnection).toHaveBeenCalledTimes(1);
    expect(configStore.patchConnection).toHaveBeenCalledWith(saved);
  });

  it("falls back to plaintext after explicit consent when keyring writes fail", async () => {
    const configStore = makeConfigStore();
    const secret = makeSecret();
    const store = new SecretStore(configStore);
    keytarMock.setPassword.mockRejectedValue(new Error("keyring locked"));

    const saved = await store.saveSecret(makeConnection(), secret, {
      allowPlaintextFallback: true,
    });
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

  it("rejects unavailable keyring fallback without consent and writes nothing", async () => {
    const configStore = makeConfigStore();
    const store = new SecretStore(configStore);
    keytarMock.setPassword.mockRejectedValue(new Error("secret service unavailable"));

    expect(await store.isKeyringAvailable()).toBe(false);

    await expect(store.saveSecret(makeConnection(), makeSecret())).rejects.toThrow(
      PLAINTEXT_CONSENT_REQUIRED_ERROR,
    );

    expect(configStore.patchConnection).not.toHaveBeenCalled();
  });

  it("uses plaintext fallback when unavailable keyring storage has consent", async () => {
    const configStore = makeConfigStore();
    const secret = makeSecret();
    const store = new SecretStore(configStore);
    keytarMock.setPassword.mockRejectedValue(new Error("secret service unavailable"));

    expect(await store.isKeyringAvailable()).toBe(false);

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
