/* oxlint-disable vitest/require-mock-type-parameters */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SecretPayload } from "../../shared/types.js";
import { SecretStore } from "./secretStore.js";
import { SERVICE_NAME } from "../../shared/constants.js";
import {
  connectionId,
  makeConfigStore,
  makeConnection,
  makeSecret,
} from "./secretStoreTestHarness.js";

const keytarMock = vi.hoisted(() => ({
  getPassword: vi.fn(),
  setPassword: vi.fn(),
  deletePassword: vi.fn(),
}));

vi.mock("keytar", () => keytarMock);

describe("SecretStore", () => {
  beforeEach(() => {
    keytarMock.getPassword.mockReset();
    keytarMock.setPassword.mockReset();
    keytarMock.deletePassword.mockReset();
  });

  it("persists secrets in the keyring when keytar can write even when plaintext is allowed", async () => {
    const configStore = makeConfigStore();
    const secret = makeSecret();
    const store = new SecretStore(configStore);
    keytarMock.setPassword.mockResolvedValue(undefined);
    keytarMock.getPassword.mockResolvedValue(JSON.stringify(secret));

    const saved = await store.saveSecret(makeConnection(), secret, {
      allowPlaintextFallback: true,
    });
    const loaded = await store.loadSecret(saved);

    expect(keytarMock.setPassword).toHaveBeenCalledWith(
      SERVICE_NAME,
      connectionId,
      JSON.stringify(secret),
    );
    expect(configStore.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({ secretStorage: "keyring", plaintextSecret: undefined }),
    );
    expect(saved.secretStorage).toBe("keyring");
    expect(loaded).toEqual(secret);
  });

  it("normalizes secret payloads before saving", async () => {
    const configStore = makeConfigStore();
    const connection = makeConnection();
    const store = new SecretStore(configStore);
    keytarMock.setPassword.mockResolvedValue(undefined);

    const saved = await store.saveSecret(connection, {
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
    expect(keytarMock.setPassword).toHaveBeenCalledWith(
      SERVICE_NAME,
      connectionId,
      JSON.stringify(expectedSecret),
    );
    expect(saved.secretStorage).toBe("keyring");
    expect(saved.plaintextSecret).toBeUndefined();
  });

  it("normalizes parseable session expiration metadata before saving", async () => {
    const configStore = makeConfigStore();
    const store = new SecretStore(configStore);
    keytarMock.setPassword.mockResolvedValue(undefined);

    await store.saveSecret(makeConnection(), {
      ...makeSecret(),
      sessionToken: " session-token ",
      sessionExpiresAt: " 2026-06-07T00:00:00.000Z ",
    });

    expect(keytarMock.setPassword).toHaveBeenCalledWith(
      SERVICE_NAME,
      connectionId,
      JSON.stringify({
        ...makeSecret(),
        sessionToken: "session-token",
        sessionExpiresAt: "2026-06-07T00:00:00.000Z",
      }),
    );
  });

  it("drops malformed session expiration metadata before plaintext fallback writes", async () => {
    const configStore = makeConfigStore();
    const store = new SecretStore(configStore);
    keytarMock.setPassword.mockRejectedValue(new Error("keyring locked"));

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
    expect(saved.plaintextSecret).toEqual(
      expect.objectContaining({
        accessKeyId: "minioadmin",
        secretAccessKey: "minioadmin",
        sessionToken: "session-token",
        disclosureAcceptedAt: expect.any(String),
      }),
    );
    expect(saved.plaintextSecret?.sessionExpiresAt).toBeUndefined();
    expect(configStore.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        plaintextSecret: expect.not.objectContaining({ sessionExpiresAt: "not-a-date" }),
      }),
    );
  });

  it("rejects malformed secret payloads before storage writes", async () => {
    const configStore = makeConfigStore();
    const store = new SecretStore(configStore);

    await expect(
      store.saveSecret(makeConnection(), { accessKeyId: "AKIA_ONLY" } as unknown as SecretPayload),
    ).rejects.toThrow("Stored credentials require string access key ID and secret access key.");

    expect(keytarMock.setPassword).not.toHaveBeenCalled();
    expect(configStore.patchConnection).not.toHaveBeenCalled();
  });

  it("rejects non-object secret payloads before storage writes", async () => {
    const configStore = makeConfigStore();
    const store = new SecretStore(configStore);

    await expect(
      store.saveSecret(makeConnection(), [] as unknown as SecretPayload),
    ).rejects.toThrow("Stored credentials require string access key ID and secret access key.");

    expect(keytarMock.setPassword).not.toHaveBeenCalled();
    expect(configStore.patchConnection).not.toHaveBeenCalled();
  });

  it("probes keyring availability and tolerates delete failures", async () => {
    const store = new SecretStore(makeConfigStore());
    keytarMock.setPassword.mockResolvedValue(undefined);
    keytarMock.deletePassword
      .mockResolvedValueOnce(true)
      .mockRejectedValueOnce(new Error("missing service"));

    expect(await store.isKeyringAvailable()).toBe(true);
    await expect(store.deleteSecret(makeConnection())).resolves.toBeUndefined();
  });
});
