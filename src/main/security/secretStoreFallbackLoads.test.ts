/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { ConnectionMetadata, SecretPayload } from "../../shared/types.js";
import { SecretStore } from "./secretStore.js";
import { makeConfigStore, makeConnection, makeSecret } from "./secretStoreTestHarness.js";

function legacyKeytar(password: string | null) {
  return {
    getPassword: vi.fn(async () => password),
    deletePassword: vi.fn(async () => true),
  };
}

describe("SecretStore plaintext fallback loading", () => {
  it("loads plaintext fallback when legacy keytar entries are missing", async () => {
    const secret = makeSecret();
    const keytar = legacyKeytar(null);
    const store = new SecretStore(makeConfigStore(), {
      loadKeytar: async () => keytar,
      safeStorage: null,
    });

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

  it("falls back to disclosed plaintext when legacy keytar payloads are malformed", async () => {
    const secret: SecretPayload = {
      ...makeSecret(),
      sessionToken: "session-token",
      sessionExpiresAt: "2026-06-07T00:00:00.000Z",
    };
    const keytar = legacyKeytar("{not-json");
    const store = new SecretStore(makeConfigStore(), {
      loadKeytar: async () => keytar,
      safeStorage: null,
    });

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

  it("fails closed for malformed keytar and plaintext secret material", async () => {
    const keytar = legacyKeytar(JSON.stringify({ accessKeyId: "missing-secret" }));
    const store = new SecretStore(makeConfigStore(), {
      loadKeytar: async () => keytar,
      safeStorage: null,
    });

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
  });

  it("fails closed when neither legacy keytar nor plaintext material is available", async () => {
    const store = new SecretStore(makeConfigStore(), {
      loadKeytar: async () => undefined,
      safeStorage: null,
    });

    await expect(
      store.loadSecret({
        ...makeConnection(),
        secretStorage: "keyring",
        plaintextSecret: undefined,
      }),
    ).rejects.toThrow("No stored credentials for this connection.");
  });
});
