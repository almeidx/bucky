import { describe, expect, it, vi } from "vitest";
import type { ValidationResult } from "../../shared/types.js";
import { ConfigStore } from "./configStore.js";
import { createConnectionInput, useTempConfigDir } from "./configStoreTestHarness.js";

const temp = useTempConfigDir();
const validation: ValidationResult = {
  ok: true,
  checkedAt: "2026-09-09T10:00:00.000Z",
  message: "Connected.",
};

async function openStore() {
  const store = new ConfigStore(temp.paths);
  await store.load();
  const created = await store.upsertConnection(createConnectionInput());
  await store.patchConnection({
    ...created,
    secretStorage: "safe-storage",
    safeStorageSecret: {
      version: 1,
      ciphertext: Buffer.from("original-encrypted-secret").toString("base64"),
    },
    updatedAt: "2026-09-09T09:00:00.000Z",
  });
  return { store, connection: store.findConnection(created.id)! };
}

describe("ConfigStore connection validation", () => {
  it.each([true, false])("persists matching validation results (ok=%s)", async (ok) => {
    const { store, connection } = await openStore();
    const result = { ...validation, ok };

    await store.patchConnectionValidation(connection, result);

    const current = store.findConnection(connection.id);
    expect(current).toEqual({
      ...connection,
      status: ok ? "verified" : "error",
      lastValidation: result,
      updatedAt: expect.any(String),
    });
    expect(current?.updatedAt).not.toBe(connection.updatedAt);

    const reloaded = new ConfigStore(temp.paths);
    await reloaded.load();
    expect(reloaded.findConnection(connection.id)).toEqual(current);
  });

  it("rejects detached snapshots even when their fields match the current record", async () => {
    const { store, connection } = await openStore();
    const save = vi.spyOn(store, "save");

    await store.patchConnectionValidation(structuredClone(connection), validation);

    expect(store.findConnection(connection.id)).toBe(connection);
    expect(save).not.toHaveBeenCalled();
  });

  it("preserves edited metadata and credentials when the timestamp did not change", async () => {
    const { store, connection } = await openStore();
    await store.patchConnection({
      ...connection,
      displayName: "Edited while testing",
      endpoint: "https://new-storage.example.test",
      maskedAccessKeyId: "AKIA...ATED",
      secretStorage: "plaintext",
      safeStorageSecret: undefined,
      plaintextSecret: {
        accessKeyId: "AKIA_UPDATED",
        secretAccessKey: "updated-secret",
        disclosureAcceptedAt: "2026-09-09T09:00:00.000Z",
      },
    });
    const edited = store.findConnection(connection.id);
    const save = vi.spyOn(store, "save");

    await store.patchConnectionValidation(connection, validation);

    expect(edited?.updatedAt).toBe(connection.updatedAt);
    expect(store.findConnection(connection.id)).toBe(edited);
    expect(save).not.toHaveBeenCalled();
    const reloaded = new ConfigStore(temp.paths);
    await reloaded.load();
    expect(reloaded.findConnection(connection.id)).toEqual(edited);
  });

  it("does not recreate a removed connection", async () => {
    const { store, connection } = await openStore();
    await store.removeConnection(connection.id);
    const save = vi.spyOn(store, "save");

    await store.patchConnectionValidation(connection, validation);

    expect(store.findConnection(connection.id)).toBeUndefined();
    expect(save).not.toHaveBeenCalled();
    const reloaded = new ConfigStore(temp.paths);
    await reloaded.load();
    expect(reloaded.findConnection(connection.id)).toBeUndefined();
  });

  it("rejects results from before removal even if equal connection data is reinserted", async () => {
    const { store, connection } = await openStore();
    await store.removeConnection(connection.id);
    await store.patchConnection(connection);
    const replacement = store.findConnection(connection.id);
    const save = vi.spyOn(store, "save");

    await store.patchConnectionValidation(connection, validation);

    expect(replacement).toEqual(connection);
    expect(store.findConnection(connection.id)).toBe(replacement);
    expect(save).not.toHaveBeenCalled();
  });

  it("keeps the first accepted result when another result targets the same old revision", async () => {
    const { store, connection } = await openStore();
    await store.patchConnectionValidation(connection, validation);
    const verified = store.findConnection(connection.id);
    const save = vi.spyOn(store, "save");

    await store.patchConnectionValidation(connection, {
      ...validation,
      ok: false,
      message: "An older pending request failed.",
    });

    expect(store.findConnection(connection.id)).toBe(verified);
    expect(verified?.lastValidation).toEqual(validation);
    expect(save).not.toHaveBeenCalled();
  });
});
