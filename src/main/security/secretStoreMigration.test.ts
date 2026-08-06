/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { SERVICE_NAME } from "../../shared/constants.js";
import { SecretStore } from "./secretStore.js";
import {
  connectionId,
  makeConfigStore,
  makeConnection,
  makeSafeStorage,
  makeSecret,
} from "./secretStoreTestHarness.js";

function legacyConnection() {
  return { ...makeConnection(), secretStorage: "keyring" as const };
}

function legacyKeytar(order?: string[]) {
  return {
    getPassword: vi.fn(async () => {
      order?.push("read-keytar");
      return JSON.stringify(makeSecret());
    }),
    deletePassword: vi.fn(async () => {
      order?.push("delete-keytar");
      return true;
    }),
  };
}

describe("SecretStore legacy keytar migration", () => {
  it("commits safeStorage ciphertext before deleting a legacy keytar entry", async () => {
    const order: string[] = [];
    const connection = legacyConnection();
    const configStore = makeConfigStore(connection);
    vi.mocked(configStore.patchConnection).mockImplementationOnce(async () => {
      order.push("commit-config");
    });
    const keytar = legacyKeytar(order);
    const safeStorage = makeSafeStorage({
      encryptStringAsync: vi.fn(async () => {
        order.push("encrypt");
        return Buffer.from("migrated-ciphertext");
      }),
    });
    const store = new SecretStore(configStore, {
      loadKeytar: async () => keytar,
      safeStorage,
    });

    await expect(store.loadSecret(connection)).resolves.toEqual(makeSecret());

    expect(order).toEqual(["read-keytar", "encrypt", "commit-config", "delete-keytar"]);
    expect(configStore.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        secretStorage: "safe-storage",
        safeStorageSecret: {
          version: 1,
          ciphertext: Buffer.from("migrated-ciphertext").toString("base64"),
        },
        plaintextSecret: undefined,
      }),
    );
    expect(keytar.deletePassword).toHaveBeenCalledWith(SERVICE_NAME, connectionId);
  });

  it("keeps legacy credentials when migration persistence is interrupted", async () => {
    const connection = legacyConnection();
    const configStore = makeConfigStore(connection);
    vi.mocked(configStore.patchConnection).mockRejectedValueOnce(new Error("rename interrupted"));
    const keytar = legacyKeytar();
    const store = new SecretStore(configStore, {
      loadKeytar: async () => keytar,
      safeStorage: makeSafeStorage(),
    });

    await expect(store.loadSecret(connection)).resolves.toEqual(makeSecret());
    expect(keytar.deletePassword).not.toHaveBeenCalled();
  });

  it("keeps legacy credentials when safeStorage encryption fails", async () => {
    const connection = legacyConnection();
    const configStore = makeConfigStore(connection);
    const keytar = legacyKeytar();
    const safeStorage = makeSafeStorage({
      encryptStringAsync: vi.fn(async () => {
        throw new Error("keychain locked");
      }),
    });
    const store = new SecretStore(configStore, {
      loadKeytar: async () => keytar,
      safeStorage,
    });

    await expect(store.loadSecret(connection)).resolves.toEqual(makeSecret());
    expect(configStore.patchConnection).not.toHaveBeenCalled();
    expect(keytar.deletePassword).not.toHaveBeenCalled();
  });

  it("recovers on a later app start after an interrupted migration", async () => {
    const connection = legacyConnection();
    const keytar = legacyKeytar();
    const interruptedConfig = makeConfigStore(connection);
    vi.mocked(interruptedConfig.patchConnection).mockRejectedValueOnce(new Error("disk full"));
    const firstStore = new SecretStore(interruptedConfig, {
      loadKeytar: async () => keytar,
      safeStorage: makeSafeStorage(),
    });

    await expect(firstStore.loadSecret(connection)).resolves.toEqual(makeSecret());
    expect(keytar.deletePassword).not.toHaveBeenCalled();

    const recoveredConfig = makeConfigStore(connection);
    const recoveredStore = new SecretStore(recoveredConfig, {
      loadKeytar: async () => keytar,
      safeStorage: makeSafeStorage(),
    });
    await expect(recoveredStore.loadSecret(connection)).resolves.toEqual(makeSecret());

    expect(keytar.getPassword).toHaveBeenCalledTimes(2);
    expect(recoveredConfig.patchConnection).toHaveBeenCalledOnce();
    expect(keytar.deletePassword).toHaveBeenCalledOnce();
  });

  it("deduplicates concurrent legacy reads and migrations", async () => {
    const connection = legacyConnection();
    const configStore = makeConfigStore(connection);
    const keytar = legacyKeytar();
    const store = new SecretStore(configStore, {
      loadKeytar: async () => keytar,
      safeStorage: makeSafeStorage(),
    });
    await expect(
      Promise.all([store.loadSecret(connection), store.loadSecret(connection)]),
    ).resolves.toEqual([makeSecret(), makeSecret()]);

    expect(keytar.getPassword).toHaveBeenCalledOnce();
    expect(configStore.patchConnection).toHaveBeenCalledOnce();
    expect(keytar.deletePassword).toHaveBeenCalledOnce();
  });

  it("shares an in-flight keytar module load across legacy connections", async () => {
    const configStore = makeConfigStore();
    vi.mocked(configStore.findConnection).mockImplementation((id) => ({
      ...legacyConnection(),
      id,
    }));
    const keytar = legacyKeytar();
    let resolveKeytar: ((value: typeof keytar) => void) | undefined;
    const keytarModule = new Promise<typeof keytar>((resolve) => {
      resolveKeytar = resolve;
    });
    const loadKeytar = vi.fn(async () => keytarModule);
    const store = new SecretStore(configStore, {
      loadKeytar,
      safeStorage: makeSafeStorage(),
    });
    const first = store.loadSecret(legacyConnection());
    const second = store.loadSecret({
      ...legacyConnection(),
      id: "conn_secret_second" as ReturnType<typeof legacyConnection>["id"],
    });

    resolveKeytar?.(keytar);
    await expect(Promise.all([first, second])).resolves.toEqual([makeSecret(), makeSecret()]);

    expect(loadKeytar).toHaveBeenCalledOnce();
    expect(keytar.getPassword).toHaveBeenCalledTimes(2);
    expect(configStore.patchConnection).toHaveBeenCalledTimes(2);
  });

  it("preserves newer connection metadata while migrating legacy credentials", async () => {
    const connection = legacyConnection();
    const current = { ...connection, displayName: "Updated while migrating" };
    const configStore = makeConfigStore(current);
    const keytar = legacyKeytar();
    const store = new SecretStore(configStore, {
      loadKeytar: async () => keytar,
      safeStorage: makeSafeStorage(),
    });

    await expect(store.loadSecret(connection)).resolves.toEqual(makeSecret());

    expect(configStore.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        displayName: "Updated while migrating",
        secretStorage: "safe-storage",
      }),
    );
  });

  it("does not resurrect a deleted connection or overwrite a newer secret save", async () => {
    const connection = legacyConnection();
    const keytar = legacyKeytar();
    const deletedConfig = makeConfigStore();
    const deletedStore = new SecretStore(deletedConfig, {
      loadKeytar: async () => keytar,
      safeStorage: makeSafeStorage(),
    });

    await expect(deletedStore.loadSecret(connection)).resolves.toEqual(makeSecret());
    expect(deletedConfig.patchConnection).not.toHaveBeenCalled();
    expect(keytar.deletePassword).not.toHaveBeenCalled();

    const replacedConfig = makeConfigStore({
      ...connection,
      secretStorage: "plaintext",
      plaintextSecret: {
        ...makeSecret(),
        disclosureAcceptedAt: "2026-08-06T00:00:00.000Z",
      },
    });
    const replacedStore = new SecretStore(replacedConfig, {
      loadKeytar: async () => keytar,
      safeStorage: makeSafeStorage(),
    });
    await expect(replacedStore.loadSecret(connection)).resolves.toEqual(makeSecret());

    expect(replacedConfig.patchConnection).not.toHaveBeenCalled();
    expect(keytar.deletePassword).not.toHaveBeenCalled();
  });

  it("does not delete legacy credentials when a replacement save cannot be committed", async () => {
    const configStore = makeConfigStore();
    vi.mocked(configStore.patchConnection).mockRejectedValueOnce(new Error("disk full"));
    const keytar = legacyKeytar();
    const store = new SecretStore(configStore, {
      loadKeytar: async () => keytar,
      safeStorage: makeSafeStorage(),
    });

    await expect(store.saveSecret(legacyConnection(), makeSecret())).rejects.toThrow("disk full");
    expect(keytar.deletePassword).not.toHaveBeenCalled();
  });
});
