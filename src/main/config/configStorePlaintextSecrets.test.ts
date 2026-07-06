import { rm, writeFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { ConfigStore } from "./configStore.js";
import { makePaths } from "./configStoreTestHarness.js";

describe("ConfigStore plaintext secret restoration", () => {
  it("normalizes restored plaintext fallback secrets and drops malformed ones", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1

[[connections]]
displayName = "Disclosed"
secretStorage = "keyring"
plaintextSecret = { accessKeyId = "AKIA_VALID", secretAccessKey = "valid-secret", sessionToken = "valid-token", sessionExpiresAt = "2026-06-07T00:00:00.000Z", disclosureAcceptedAt = "2026-06-06T00:00:00.000Z" }

[[connections]]
displayName = "Malformed"
secretStorage = "plaintext"
plaintextSecret = { accessKeyId = "AKIA_BAD", disclosureAcceptedAt = "2026-06-06T00:00:00.000Z" }

[[connections]]
displayName = "Invalid Disclosure"
secretStorage = "plaintext"
plaintextSecret = { accessKeyId = "AKIA_DISCLOSURE", secretAccessKey = "valid-secret", disclosureAcceptedAt = "not-a-date" }

[[connections]]
displayName = "Invalid Session Expiry"
secretStorage = "plaintext"
plaintextSecret = { accessKeyId = "AKIA_EXPIRY", secretAccessKey = "valid-secret", sessionToken = "valid-token", sessionExpiresAt = "not-a-date", disclosureAcceptedAt = "2026-06-06T00:00:00.000Z" }
`,
      );

      const store = new ConfigStore(paths);
      const loaded = await store.load();
      const disclosed = loaded.connections.find(
        (connection) => connection.displayName === "Disclosed",
      );
      const malformed = loaded.connections.find(
        (connection) => connection.displayName === "Malformed",
      );
      const invalidDisclosure = loaded.connections.find(
        (connection) => connection.displayName === "Invalid Disclosure",
      );
      const invalidSessionExpiry = loaded.connections.find(
        (connection) => connection.displayName === "Invalid Session Expiry",
      );

      expect(disclosed).toEqual(
        expect.objectContaining({
          secretStorage: "plaintext",
          plaintextSecret: {
            accessKeyId: "AKIA_VALID",
            secretAccessKey: "valid-secret",
            sessionToken: "valid-token",
            sessionExpiresAt: "2026-06-07T00:00:00.000Z",
            disclosureAcceptedAt: "2026-06-06T00:00:00.000Z",
          },
        }),
      );
      expect(malformed).toEqual(
        expect.objectContaining({
          secretStorage: "keyring",
          plaintextSecret: undefined,
        }),
      );
      expect(invalidDisclosure).toEqual(
        expect.objectContaining({
          secretStorage: "keyring",
          plaintextSecret: undefined,
        }),
      );
      expect(invalidSessionExpiry).toEqual(
        expect.objectContaining({
          secretStorage: "plaintext",
          plaintextSecret: {
            accessKeyId: "AKIA_EXPIRY",
            secretAccessKey: "valid-secret",
            sessionToken: "valid-token",
            disclosureAcceptedAt: "2026-06-06T00:00:00.000Z",
          },
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("does not restore plaintext storage without a disclosed plaintext secret", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1

[[connections]]
displayName = "Missing Secret"
secretStorage = "plaintext"

[[connections]]
displayName = "Malformed Storage"
secretStorage = "vault"
`,
      );

      const store = new ConfigStore(paths);
      const loaded = await store.load();

      expect(loaded.connections).toEqual([
        expect.objectContaining({
          displayName: "Missing Secret",
          secretStorage: "keyring",
          plaintextSecret: undefined,
        }),
        expect.objectContaining({
          displayName: "Malformed Storage",
          secretStorage: "keyring",
          plaintextSecret: undefined,
        }),
      ]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
