import { readFile, rm, writeFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { ConfigStore } from "./configStore.js";
import { makePaths } from "./configStoreTestHarness.js";

const ciphertext = Buffer.from("encrypted-secret").toString("base64");

describe("ConfigStore safeStorage secret restoration", () => {
  it("persists versioned safeStorage ciphertext in schema 2", async () => {
    const { root, paths } = await makePaths();
    try {
      const store = new ConfigStore(paths);
      await store.load();
      const connection = await store.upsertConnection({
        displayName: "Local",
        provider: "minio",
        endpoint: "http://localhost:9000",
        region: "us-east-1",
        addressing: "path",
        skipTlsVerify: false,
        acceptedHttpWarning: true,
        acceptedTlsWarning: false,
        pinnedBuckets: [],
        secret: { accessKeyId: "minioadmin", secretAccessKey: "minioadmin" },
      });

      await store.patchConnection({
        ...connection,
        secretStorage: "safe-storage",
        safeStorageSecret: { version: 1, ciphertext },
      });

      const raw = await readFile(paths.configFile, "utf8");
      expect(raw).toContain("schemaVersion = 2");
      expect(raw).toContain(ciphertext);

      const restored = new ConfigStore(paths);
      const loaded = await restored.load();
      expect(loaded.connections[0]).toEqual(
        expect.objectContaining({
          secretStorage: "safe-storage",
          safeStorageSecret: { version: 1, ciphertext },
          plaintextSecret: undefined,
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("accepts safeStorage ciphertext from schema 1 during upgrade", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1

[[connections]]
displayName = "Migrated"
secretStorage = "safe-storage"
safeStorageSecret = { version = 1, ciphertext = "${ciphertext}" }
`,
      );

      const loaded = await new ConfigStore(paths).load();

      expect(loaded.schemaVersion).toBe(2);
      expect(loaded.connections[0]).toEqual(
        expect.objectContaining({
          secretStorage: "safe-storage",
          safeStorageSecret: { version: 1, ciphertext },
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("drops malformed ciphertext and lets disclosed plaintext take precedence", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 2

[[connections]]
displayName = "Malformed version"
secretStorage = "safe-storage"
safeStorageSecret = { version = 2, ciphertext = "${ciphertext}" }

[[connections]]
displayName = "Malformed base64"
secretStorage = "safe-storage"
safeStorageSecret = { version = 1, ciphertext = "not-base64" }

[[connections]]
displayName = "Disclosed plaintext"
secretStorage = "safe-storage"
safeStorageSecret = { version = 1, ciphertext = "${ciphertext}" }
plaintextSecret = { accessKeyId = "AKIA_VALID", secretAccessKey = "valid-secret", disclosureAcceptedAt = "2026-06-06T00:00:00.000Z" }
`,
      );

      const loaded = await new ConfigStore(paths).load();

      expect(loaded.connections).toEqual([
        expect.objectContaining({
          displayName: "Malformed version",
          secretStorage: "keyring",
          safeStorageSecret: undefined,
        }),
        expect.objectContaining({
          displayName: "Malformed base64",
          secretStorage: "keyring",
          safeStorageSecret: undefined,
        }),
        expect.objectContaining({
          displayName: "Disclosed plaintext",
          secretStorage: "plaintext",
          safeStorageSecret: undefined,
          plaintextSecret: expect.objectContaining({ accessKeyId: "AKIA_VALID" }),
        }),
      ]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
