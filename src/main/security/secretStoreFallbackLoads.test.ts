/* oxlint-disable vitest/require-mock-type-parameters */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ConnectionMetadata, SecretPayload } from "../../shared/types.js";
import { SecretStore } from "./secretStore.js";
import { makeConfigStore, makeConnection, makeSecret } from "./secretStoreTestHarness.js";

const keytarMock = vi.hoisted(() => ({
  getPassword: vi.fn(),
  setPassword: vi.fn(),
  deletePassword: vi.fn(),
}));

vi.mock("keytar", () => keytarMock);

describe("SecretStore plaintext fallback loading", () => {
  beforeEach(() => {
    keytarMock.getPassword.mockReset();
    keytarMock.setPassword.mockReset();
    keytarMock.deletePassword.mockReset();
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
});
