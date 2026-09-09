import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CONNECTION_CREATION_ROLLBACK_FAILED_ERROR,
  PLAINTEXT_CONSENT_REQUIRED_ERROR,
} from "../../shared/constants.js";
import type { RendererSnapshot } from "../../shared/types.js";
import { ConfigStore } from "../config/configStore.js";
import { createConnectionInput, useTempConfigDir } from "../config/configStoreTestHarness.js";
import { SecretStore } from "../security/secretStore.js";
import { makeSafeStorage } from "../security/secretStoreTestHarness.js";
import { makeIpcConnectionInputHarness } from "./ipcConnectionInputsTestHarness.js";
import { getIpcHandler, importersMock, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe.each(["manual", "import"] as const)("%s connection creation persistence", (source) => {
  const temp = useTempConfigDir();
  const input = createConnectionInput({
    endpoint: "https://objects.example.test",
    acceptedHttpWarning: false,
  });
  beforeEach(resetIpcTestHarnessMocks);

  async function setup() {
    const configStore = new ConfigStore(temp.paths);
    await configStore.load();
    const safeStorage = makeSafeStorage();
    const secretStore = new SecretStore(configStore, { safeStorage });
    const { context, s3 } = makeIpcConnectionInputHarness();
    context.configStore = configStore;
    context.secretStore = secretStore;
    importersMock.loadImportMaterial.mockResolvedValue({
      candidate: {
        id: "aws:default",
        source: "aws",
        profileName: "default",
        displayName: input.displayName,
        provider: input.provider,
        endpoint: input.endpoint,
        region: input.region,
        addressing: input.addressing,
        hasSecret: true,
      },
      secret: input.secret,
    });
    const { registerIpc } = await import("./ipc.js");
    registerIpc(context);
    const create = async (acceptPlaintextStorage = false) =>
      source === "manual"
        ? getIpcHandler("connection:create")({}, { ...input, acceptPlaintextStorage })
        : getIpcHandler("import:connection")({}, "aws:default", false, acceptPlaintextStorage);
    return { configStore, secretStore, safeStorage, context, s3, create };
  }

  it.each(["unavailable", "encryption failure"])(
    "rolls back and creates exactly one usable record after %s, consent and retry",
    async (failure) => {
      const { configStore, secretStore, safeStorage, create, context, s3 } = await setup();
      expect(await secretStore.isSecureStorageAvailable()).toBe(true);
      if (failure === "unavailable") {
        vi.mocked(safeStorage.isAsyncEncryptionAvailable).mockResolvedValue(false);
      } else {
        vi.mocked(safeStorage.encryptStringAsync).mockRejectedValue(new Error("Encryption failed"));
      }
      const upsert = vi.spyOn(configStore, "upsertConnection");

      await expect(create()).rejects.toThrow(PLAINTEXT_CONSENT_REQUIRED_ERROR);
      expect((await new ConfigStore(temp.paths).load()).connections).toHaveLength(0);
      expect(configStore.snapshot.connections).toHaveLength(0);
      expect(context.broadcast).not.toHaveBeenCalled();
      expect(s3.invalidateClientCache).not.toHaveBeenCalled();
      const failedId = (await upsert.mock.results[0]!.value).id;

      await create(true);
      const restored = new ConfigStore(temp.paths);
      const retried = await restored.load();
      expect(retried.connections).toHaveLength(1);
      const connection = retried.connections[0]!;
      expect(connection.id).not.toBe(failedId);
      expect(connection.secretStorage).toBe("plaintext");
      await expect(
        new SecretStore(restored, { safeStorage }).loadSecret(connection),
      ).resolves.toEqual(input.secret);
      expect(context.broadcast).toHaveBeenCalledOnce();
      expect(s3.invalidateClientCache).toHaveBeenCalledExactlyOnceWith(connection.id);
    },
  );

  it("rolls back credential persistence failure without removing another saved connection", async () => {
    const { configStore, secretStore, create, context, s3 } = await setup();
    const existing = await configStore.upsertConnection({ ...input, displayName: "Existing" });
    await secretStore.saveSecret(existing, input.secret);
    const storedExisting = configStore.snapshot.connections[0]!;
    const saveError = new Error("Credential write failed");
    const save = configStore.save.bind(configStore);
    vi.spyOn(configStore, "save").mockImplementationOnce(save).mockRejectedValueOnce(saveError);

    await expect(create()).rejects.toBe(saveError);

    const restored = new ConfigStore(temp.paths);
    expect((await restored.load()).connections).toEqual([storedExisting]);
    expect(configStore.snapshot.connections).toEqual([storedExisting]);
    expect(context.broadcast).not.toHaveBeenCalled();
    expect(s3.invalidateClientCache).not.toHaveBeenCalled();
    await create();
    expect((await new ConfigStore(temp.paths).load()).connections).toHaveLength(2);
  });

  it.each(["consent", "persistence"])(
    "reports both %s save failure and rollback failure when the orphan remains on disk",
    async (failure) => {
      const { configStore, safeStorage, create, context, s3 } = await setup();
      const saveError = new Error(
        failure === "consent" ? PLAINTEXT_CONSENT_REQUIRED_ERROR : "Credential write failed",
      );
      const rollbackError = new Error("Cleanup disk write failed");
      const save = configStore.save.bind(configStore);
      const write = vi.spyOn(configStore, "save").mockImplementationOnce(save);
      if (failure === "consent") {
        vi.mocked(safeStorage.encryptStringAsync).mockRejectedValue(new Error("Encryption failed"));
      } else {
        write.mockRejectedValueOnce(saveError);
      }
      write.mockRejectedValueOnce(rollbackError);
      const remove = vi.spyOn(configStore, "removeConnection");

      const error = await create().catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(AggregateError);
      const aggregate = error as AggregateError;
      expect(aggregate.message).toContain(CONNECTION_CREATION_ROLLBACK_FAILED_ERROR);
      expect(aggregate.message).toContain(saveError.message);
      expect(aggregate.message).toContain(rollbackError.message);
      expect(aggregate.message).toContain("may remain");
      expect(aggregate.errors).toEqual([saveError, rollbackError]);
      expect(aggregate.cause).toBe(aggregate.errors[0]);
      expect(remove).toHaveBeenCalledOnce();
      // removeConnection has already changed memory, but its disk write failed.
      expect(configStore.snapshot.connections).toHaveLength(0);
      const persisted = (await new ConfigStore(temp.paths).load()).connections;
      expect(persisted).toHaveLength(1);
      expect(persisted[0]!.id).toBe(remove.mock.calls[0]![0]);
      expect(persisted[0]!.safeStorageSecret).toBeUndefined();
      expect(persisted[0]!.plaintextSecret).toBeUndefined();
      expect(context.broadcast).not.toHaveBeenCalled();
      expect(s3.invalidateClientCache).not.toHaveBeenCalled();
    },
  );

  it.each(["safe-storage", "plaintext"] as const)(
    "durably creates usable %s credentials",
    async (storage) => {
      const { configStore, safeStorage, create } = await setup();
      if (storage === "plaintext") {
        vi.mocked(safeStorage.isAsyncEncryptionAvailable).mockResolvedValue(false);
      }
      const remove = vi.spyOn(configStore, "removeConnection");
      const result = (await create(storage === "plaintext")) as RendererSnapshot;
      const restored = new ConfigStore(temp.paths);
      const persisted = (await restored.load()).connections;
      expect(persisted).toHaveLength(1);
      expect(persisted[0]).toMatchObject({
        displayName: input.displayName,
        provider: input.provider,
        endpoint: input.endpoint,
        region: input.region,
        addressing: input.addressing,
        secretStorage: storage,
      });
      await expect(
        new SecretStore(restored, { safeStorage }).loadSecret(persisted[0]!),
      ).resolves.toEqual(input.secret);
      expect(result.config.connections).toHaveLength(1);
      expect(result.config.connections[0]).not.toHaveProperty("safeStorageSecret");
      expect(result.config.connections[0]).not.toHaveProperty("plaintextSecret");
      expect(remove).not.toHaveBeenCalled();
    },
  );

  it.each(["broadcast", "snapshot"] as const)(
    "retains a usable creation when %s fails after credentials are saved",
    async (failure) => {
      const { configStore, safeStorage, create, context } = await setup();
      const error = new Error(`${failure} failed`);
      const remove = vi.spyOn(configStore, "removeConnection");
      if (failure === "broadcast") {
        vi.spyOn(context, "broadcast").mockRejectedValueOnce(error);
      } else {
        vi.spyOn(context, "capabilities").mockRejectedValueOnce(error);
      }

      await expect(create()).rejects.toBe(error);

      const restored = new ConfigStore(temp.paths);
      const persisted = (await restored.load()).connections;
      expect(persisted).toHaveLength(1);
      await expect(
        new SecretStore(restored, { safeStorage }).loadSecret(persisted[0]!),
      ).resolves.toEqual(input.secret);
      expect(remove).not.toHaveBeenCalled();
    },
  );
});
