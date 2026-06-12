/* oxlint-disable vitest/require-mock-type-parameters */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId, ConnectionMetadata, SecretPayload } from "../shared/types.js";
import type { ConfigStore } from "./configStore.js";
import { SecretStore } from "./secretStore.js";
import { SERVICE_NAME } from "../shared/constants.js";

const keytarMock = vi.hoisted(() => ({
  getPassword: vi.fn(),
  setPassword: vi.fn(),
  deletePassword: vi.fn(),
}));

vi.mock("keytar", () => keytarMock);

const connectionId = "conn_secret" as ConnectionId;

describe("SecretStore", () => {
  beforeEach(() => {
    keytarMock.getPassword.mockReset();
    keytarMock.setPassword.mockReset();
    keytarMock.deletePassword.mockReset();
  });

  it("persists secrets in the keyring when keytar can write", async () => {
    const configStore = makeConfigStore();
    const secret = makeSecret();
    const store = new SecretStore(configStore);
    keytarMock.setPassword.mockResolvedValue(undefined);
    keytarMock.getPassword.mockResolvedValue(JSON.stringify(secret));

    const saved = await store.saveSecret(makeConnection(), secret);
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

    const saved = await store.saveSecret(makeConnection(), {
      ...makeSecret(),
      sessionToken: "session-token",
      sessionExpiresAt: "not-a-date",
    });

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

  it("loads plaintext fallback when keyring entries are missing", async () => {
    const secret = makeSecret();
    const store = new SecretStore(makeConfigStore());
    keytarMock.getPassword.mockResolvedValue(null);

    await expect(
      store.loadSecret({
        ...makeConnection(),
        secretStorage: "keyring",
        plaintextSecret: {
          ...secret,
          disclosureAcceptedAt: "2026-06-06T00:00:00.000Z",
        },
      }),
    ).resolves.toEqual(secret);
  });

  it("falls back to disclosed plaintext when keyring payloads are malformed", async () => {
    const secret: SecretPayload = {
      ...makeSecret(),
      sessionToken: "session-token",
      sessionExpiresAt: "2026-06-07T00:00:00.000Z",
    };
    const store = new SecretStore(makeConfigStore());
    keytarMock.getPassword.mockResolvedValue("{not-json");

    await expect(
      store.loadSecret({
        ...makeConnection(),
        secretStorage: "keyring",
        plaintextSecret: {
          ...secret,
          disclosureAcceptedAt: "2026-06-06T00:00:00.000Z",
        },
      }),
    ).resolves.toEqual(secret);
  });

  it("fails closed for malformed keyring and plaintext secret material", async () => {
    const store = new SecretStore(makeConfigStore());
    keytarMock.getPassword.mockResolvedValue(JSON.stringify({ accessKeyId: "missing-secret" }));

    await expect(
      store.loadSecret({
        ...makeConnection(),
        secretStorage: "keyring",
        plaintextSecret: {
          accessKeyId: "AKIA_MALFORMED",
          disclosureAcceptedAt: "2026-06-06T00:00:00.000Z",
        } as ConnectionMetadata["plaintextSecret"],
      }),
    ).rejects.toThrow("No stored credentials for this connection.");

    await expect(
      store.loadSecret({
        ...makeConnection(),
        secretStorage: "keyring",
        plaintextSecret: {
          ...makeSecret(),
          disclosureAcceptedAt: "not-a-date",
        },
      }),
    ).rejects.toThrow("No stored credentials for this connection.");

    await expect(
      store.loadSecret({
        ...makeConnection(),
        secretStorage: "keyring",
        plaintextSecret: {
          ...makeSecret(),
          disclosureAcceptedAt: "   ",
        },
      }),
    ).rejects.toThrow("No stored credentials for this connection.");
  });

  it("fails closed when no keyring or plaintext secret is available", async () => {
    const store = new SecretStore(makeConfigStore());
    keytarMock.getPassword.mockResolvedValue(null);

    await expect(
      store.loadSecret({
        ...makeConnection(),
        secretStorage: "keyring",
        plaintextSecret: undefined,
      }),
    ).rejects.toThrow("No stored credentials for this connection.");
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

function makeConfigStore(): ConfigStore {
  return {
    patchConnection: vi.fn(async () => undefined),
  } as unknown as ConfigStore;
}

function makeConnection(): ConnectionMetadata {
  return {
    id: connectionId,
    displayName: "Local",
    provider: "minio",
    endpoint: "http://127.0.0.1:9000",
    region: "us-east-1",
    addressing: "path",
    maskedAccessKeyId: "mini...dmin",
    skipTlsVerify: false,
    acceptedHttpWarning: true,
    pinnedBuckets: ["bucket"],
    bucketRegions: {},
    status: "unverified",
    secretStorage: "plaintext",
    createdAt: "2026-06-06T00:00:00.000Z",
    updatedAt: "2026-06-06T00:00:00.000Z",
  };
}

function makeSecret(): SecretPayload {
  return {
    accessKeyId: "minioadmin",
    secretAccessKey: "minioadmin",
  };
}
