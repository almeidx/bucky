import { chmod, mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "smol-toml";
import { describe, expect, it, vi } from "vitest";
import { defaultConfig } from "../../shared/modelDefaults.js";
import { ConfigStore } from "./configStore.js";
import { createConnectionInput, useTempConfigDir } from "./configStoreTestHarness.js";

const temp = useTempConfigDir();
const ciphertext = Buffer.from("encrypted-secret").toString("base64");

async function openStore(logger?: { warn: (message: string, detail?: unknown) => void }) {
  const store = new ConfigStore(temp.paths, logger);
  await store.load();
  return store;
}

describe("ConfigStore", () => {
  describe("config file lifecycle", () => {
    it("normalizes legacy TOML, updates connections, and persists preferences", async () => {
      await writeFile(
        temp.paths.configFile,
        `
schemaVersion = 0
rowSoftCeiling = "5000"
defaultDownloadDirectory = 42
alwaysAskDownloadDirectory = true
verboseLogging = true
secretAccessKey = "must-not-survive"
sessionToken = "must-not-survive"

[[connections]]
displayName = "Legacy"
provider = "obsolete-s3-provider"
endpoint = "https://legacy.example.test"
addressing = "website"
status = "stale"
secretStorage = "vault"
pinnedBuckets = "not-an-array"
bucketRegions = "not-a-map"
maskedAccessKeyId = 42
customCaBundlePath = 123
`,
      );
      const store = new ConfigStore(temp.paths);

      const loaded = await store.load();
      const legacy = loaded.connections[0]!;
      expect(loaded.schemaVersion).toBe(2);
      expect(loaded.rowSoftCeiling).toBe(5000);
      expect(loaded.defaultDownloadDirectory).toBeUndefined();
      expect("secretAccessKey" in loaded).toBe(false);
      expect("sessionToken" in loaded).toBe(false);
      expect(legacy.displayName).toBe("Legacy");
      expect(legacy.provider).toBe("custom");
      expect(legacy.region).toBe("us-east-1");
      expect(legacy.addressing).toBe("path");
      expect(legacy.status).toBe("unverified");
      expect(legacy.secretStorage).toBe("keyring");
      expect(legacy.pinnedBuckets).toEqual([]);
      expect(legacy.bucketRegions).toEqual({});
      expect(legacy.maskedAccessKeyId).toBe("");
      expect(legacy.customCaBundlePath).toBeUndefined();

      const created = await store.upsertConnection(createConnectionInput());
      const updated = await store.upsertConnection({
        id: created.id,
        displayName: "Local Updated",
        endpoint: "http://127.0.0.1:9000",
        secret: {
          accessKeyId: "AKIA_UPDATED",
          secretAccessKey: "updated",
        },
      });
      await store.setDefaultDownloadDirectory("/tmp/downloads", false);
      await store.setRowSoftCeiling(7500);
      await store.setVerboseLogging(false);
      await store.removeConnection(legacy.id);

      expect(updated.displayName).toBe("Local Updated");
      expect(updated.maskedAccessKeyId).toBe("AKIA...ATED");
      expect(store.findConnection(created.id)?.endpoint).toBe("http://127.0.0.1:9000");
      expect(store.snapshot.connections.map((connection) => connection.id)).toEqual([created.id]);
      expect(store.snapshot.defaultDownloadDirectory).toBe("/tmp/downloads");
      expect(store.snapshot.rowSoftCeiling).toBe(7500);
      expect(store.snapshot.verboseLogging).toBe(false);
    });

    it("ignores unsupported future config schemas without rewriting the file on load", async () => {
      const futureConfig = `
schemaVersion = 3
rowSoftCeiling = 5000
secretAccessKey = "must-not-load"

[[connections]]
displayName = "Future"
endpoint = "https://future.example.test"
plaintextSecret = { accessKeyId = "AKIA_FUTURE", secretAccessKey = "future-secret", disclosureAcceptedAt = "2026-06-06T00:00:00.000Z" }
`;
      await writeFile(temp.paths.configFile, futureConfig);

      const loaded = await new ConfigStore(temp.paths).load();

      expect(loaded).toEqual(
        expect.objectContaining({
          schemaVersion: 2,
          rowSoftCeiling: 250_000,
          connections: [],
        }),
      );
      expect(await readFile(temp.paths.configFile, "utf8")).toBe(futureConfig);
    });

    it("repairs permissive existing config file permissions after load", async () => {
      await writeFile(
        temp.paths.configFile,
        `
schemaVersion = 1
rowSoftCeiling = 9000
`,
      );
      await chmod(temp.paths.configFile, 0o644);

      const loaded = await new ConfigStore(temp.paths).load();

      expect(loaded.rowSoftCeiling).toBe(9000);
      expect((await stat(temp.paths.configFile)).mode & 0o777).toBe(0o600);
    });

    it("preserves an unparsable config file instead of overwriting it with defaults", async () => {
      const corruptContent = "[[connections]\nnot toml";
      await writeFile(temp.paths.configFile, corruptContent);
      const logger = { warn: vi.fn<(message: string, detail?: unknown) => void>() };

      const loaded = await new ConfigStore(temp.paths, logger).load();

      expect(loaded).toEqual(defaultConfig());
      await expect(readFile(temp.paths.configFile, "utf8")).rejects.toMatchObject({
        code: "ENOENT",
      });
      const entries = await readdir(temp.root);
      const backups = entries.filter((name) => name.startsWith("config.toml.corrupt-"));
      expect(backups).toHaveLength(1);
      expect(await readFile(join(temp.root, backups[0]!), "utf8")).toBe(corruptContent);
      expect(logger.warn).toHaveBeenCalled();
    });

    it("still initializes defaults when the config file is missing", async () => {
      const loaded = await new ConfigStore(temp.paths).load();

      expect(loaded).toEqual(defaultConfig());
      const raw = await readFile(temp.paths.configFile, "utf8");
      expect((parse(raw) as { schemaVersion: number }).schemaVersion).toBe(2);
      const entries = await readdir(temp.root);
      expect(entries.some((name) => name.startsWith("config.toml.corrupt-"))).toBe(false);
    });

    it("does not destroy config data when reading it fails with a non-ENOENT error", async () => {
      await mkdir(temp.paths.configFile);
      const logger = { warn: vi.fn<(message: string, detail?: unknown) => void>() };

      const loaded = await new ConfigStore(temp.paths, logger).load();

      expect(loaded).toEqual(defaultConfig());
      const entries = await readdir(temp.root);
      const preservedNames = entries.filter(
        (name) => name === "config.toml" || name.startsWith("config.toml.corrupt-"),
      );
      expect(preservedNames.length).toBeGreaterThan(0);
      for (const name of preservedNames) {
        expect((await stat(join(temp.root, name))).isDirectory()).toBe(true);
      }
    });

    it("serializes concurrent saves so no mutation is lost", async () => {
      const store = await openStore();

      await Promise.all([
        store.upsertConnection(createConnectionInput({ pinnedBuckets: ["bucket"] })),
        store.setRowSoftCeiling(7500),
        store.setVerboseLogging(true),
      ]);

      const loaded = await new ConfigStore(temp.paths).load();

      expect(loaded.connections).toHaveLength(1);
      expect(loaded.connections[0]?.displayName).toBe("Local");
      expect(loaded.rowSoftCeiling).toBe(7500);
      expect(loaded.verboseLogging).toBe(true);
    });

    // Root ignores directory permission bits, so the chmod below cannot produce the
    // EACCES this test needs to observe the deferred-backup retry.
    it.skipIf(process.getuid?.() === 0)(
      "retries a deferred corrupt-config backup before the next overwrite",
      async () => {
        const corruptContent = "[[connections]\nnot toml";
        await writeFile(temp.paths.configFile, corruptContent);
        // Denying write on the containing directory makes the preserve-aside rename fail
        // with a real, transient-style EACCES instead of mocking fs.
        await chmod(temp.root, 0o500);
        const logger = { warn: vi.fn<(message: string, detail?: unknown) => void>() };
        const store = new ConfigStore(temp.paths, logger);

        const loaded = await store.load();
        await chmod(temp.root, 0o700);

        expect(loaded).toEqual(defaultConfig());
        expect(await readFile(temp.paths.configFile, "utf8")).toBe(corruptContent);

        await store.setVerboseLogging(true);

        const entries = await readdir(temp.root);
        const backups = entries.filter((name) => name.startsWith("config.toml.corrupt-"));
        expect(backups).toHaveLength(1);
        expect(await readFile(join(temp.root, backups[0]!), "utf8")).toBe(corruptContent);
        const rawConfig = await readFile(temp.paths.configFile, "utf8");
        expect((parse(rawConfig) as { verboseLogging: boolean }).verboseLogging).toBe(true);
        expect(logger.warn).toHaveBeenCalledTimes(2);
      },
    );
  });

  describe("connection upserts", () => {
    it("normalizes create and update inputs before persisting connection metadata", async () => {
      const store = await openStore();

      const created = await store.upsertConnection({
        displayName: "Boundary",
        provider: "legacy-provider",
        endpoint: "https://objects.example.test",
        region: "us-east-1",
        addressing: "website",
        customCaBundlePath: 123,
        skipTlsVerify: 1,
        acceptedHttpWarning: "yes",
        acceptedTlsWarning: "yes",
        pinnedBuckets: [" logs ", 7, "logs", ""],
        secret: {
          accessKeyId: "AKIA_BOUNDARY",
          secretAccessKey: "secret",
        },
      } as unknown as Parameters<ConfigStore["upsertConnection"]>[0]);

      expect(created.provider).toBe("custom");
      expect(created.addressing).toBe("path");
      expect(created.customCaBundlePath).toBeUndefined();
      expect(created.skipTlsVerify).toBe(false);
      expect(created.acceptedHttpWarning).toBe(false);
      expect(created.acceptedTlsWarning).toBe(false);
      expect(created.pinnedBuckets).toEqual(["logs"]);

      const updated = await store.upsertConnection({
        id: created.id,
        provider: "obsolete-provider",
        addressing: "website",
        region: "eu-west-1",
        customCaBundlePath: 0,
        skipTlsVerify: "",
        acceptedHttpWarning: 1,
        acceptedTlsWarning: 1,
        pinnedBuckets: [" reports ", false, "reports"],
        secret: {
          accessKeyId: 99,
          secretAccessKey: "updated",
        },
      } as unknown as Parameters<ConfigStore["upsertConnection"]>[0]);

      expect(updated.provider).toBe("custom");
      expect(updated.addressing).toBe("path");
      expect(updated.region).toBe("eu-west-1");
      expect(updated.customCaBundlePath).toBeUndefined();
      expect(updated.skipTlsVerify).toBe(false);
      expect(updated.acceptedHttpWarning).toBe(false);
      expect(updated.acceptedTlsWarning).toBe(false);
      expect(updated.pinnedBuckets).toEqual(["reports"]);
      expect(updated.maskedAccessKeyId).toBe("");
    });

    it("inserts and persists patched connections that are not already tracked", async () => {
      const store = await openStore();

      const created = await store.upsertConnection(
        createConnectionInput({
          displayName: "Primary",
          pinnedBuckets: ["logs"],
          secret: { accessKeyId: "AKIA_PRIMARY", secretAccessKey: "secret" },
        }),
      );
      const patched = {
        ...created,
        id: `${created.id}-patched` as typeof created.id,
        displayName: "Patched",
        endpoint: "https://objects.example.test",
        pinnedBuckets: [" reports ", "reports", " "],
        bucketRegions: { " reports ": " eu-west-1 ", empty: " " },
        updatedAt: new Date().toISOString(),
      };
      const expectedPatched = {
        ...patched,
        pinnedBuckets: ["reports"],
        bucketRegions: { reports: "eu-west-1" },
        lastValidation: undefined,
        secretStorage: "keyring" as const,
        safeStorageSecret: undefined,
        plaintextSecret: undefined,
      };

      await store.patchConnection(patched);

      expect(store.snapshot.connections.map((connection) => connection.id)).toEqual([
        created.id,
        patched.id,
      ]);
      expect(store.findConnection(patched.id)).toEqual(expectedPatched);

      const reloaded = new ConfigStore(temp.paths);
      await reloaded.load();
      expect(reloaded.findConnection(patched.id)).toEqual(expectedPatched);
    });

    it("rejects update-shaped upserts for unknown connection ids", async () => {
      const store = await openStore();

      await expect(
        store.upsertConnection({
          id: "missing",
          endpoint: "https://objects.example.test",
        } as unknown as Parameters<ConfigStore["upsertConnection"]>[0]),
      ).rejects.toThrow("Connection not found.");
      expect(store.snapshot.connections).toEqual([]);
    });

    it("clears an existing custom CA bundle path when updates explicitly set it empty", async () => {
      const store = await openStore();

      const created = await store.upsertConnection(
        createConnectionInput({
          displayName: "Self signed",
          endpoint: "https://localhost:9000",
          customCaBundlePath: "/tmp/minio-ca.pem",
          acceptedHttpWarning: false,
          secret: { accessKeyId: "AKIA_CA", secretAccessKey: "secret" },
        }),
      );

      expect(created.customCaBundlePath).toBe("/tmp/minio-ca.pem");

      const clearedWithUndefined = await store.upsertConnection({
        id: created.id,
        customCaBundlePath: undefined,
      });

      expect(clearedWithUndefined.customCaBundlePath).toBeUndefined();

      const restored = await store.upsertConnection({
        id: created.id,
        customCaBundlePath: "/tmp/other-ca.pem",
      });
      expect(restored.customCaBundlePath).toBe("/tmp/other-ca.pem");

      const clearedWithEmptyString = await store.upsertConnection({
        id: created.id,
        customCaBundlePath: "",
      });

      expect(clearedWithEmptyString.customCaBundlePath).toBeUndefined();
      expect(store.findConnection(created.id)?.customCaBundlePath).toBeUndefined();
    });
  });

  describe("preference setter coercion", () => {
    it.each([
      {
        label: "a non-string directory",
        directory: 123,
        alwaysAsk: "yes",
        expectedDirectory: undefined,
        expectedAlwaysAsk: false,
      },
      {
        label: "a blank directory",
        directory: "",
        alwaysAsk: 0,
        expectedDirectory: undefined,
        expectedAlwaysAsk: false,
      },
      {
        label: "a numeric always-ask flag",
        directory: "/tmp/downloads",
        alwaysAsk: 1,
        expectedDirectory: "/tmp/downloads",
        expectedAlwaysAsk: false,
      },
      {
        label: "a boolean always-ask flag",
        directory: "/tmp/downloads",
        alwaysAsk: true,
        expectedDirectory: "/tmp/downloads",
        expectedAlwaysAsk: true,
      },
    ])(
      "resolves the download directory preference for $label",
      async ({ directory, alwaysAsk, expectedDirectory, expectedAlwaysAsk }) => {
        const store = await openStore();

        await store.setDefaultDownloadDirectory(directory, alwaysAsk);

        expect(store.snapshot.defaultDownloadDirectory).toBe(expectedDirectory);
        expect(store.snapshot.alwaysAskDownloadDirectory).toBe(expectedAlwaysAsk);
      },
    );

    it.each([
      { label: "numeric string", ceiling: "9000", expected: 9000 },
      { label: "boolean", ceiling: true, expected: 9000 },
      { label: "array", ceiling: ["12000"], expected: 9000 },
      { label: "object", ceiling: { value: 12000 }, expected: 9000 },
    ])("resolves the row soft ceiling for $label", async ({ ceiling, expected }) => {
      const store = await openStore();
      await store.setRowSoftCeiling(9000);

      await store.setRowSoftCeiling(ceiling);

      expect(store.snapshot.rowSoftCeiling).toBe(expected);
    });

    it.each([
      { label: "non-empty string", verbose: "enabled", expected: false },
      { label: "true", verbose: true, expected: true },
      { label: "empty string", verbose: "", expected: false },
    ])("coerces verbose logging for $label", async ({ verbose, expected }) => {
      const store = await openStore();

      await expect(store.setVerboseLogging(verbose)).resolves.toBe(expected);
      expect(store.snapshot.verboseLogging).toBe(expected);
    });
  });

  describe("secret persistence", () => {
    it("writes versioned TOML and preserves plaintext fallback disclosure", async () => {
      const store = await openStore();
      const connection = await store.upsertConnection(
        createConnectionInput({ pinnedBuckets: ["bucket"] }),
      );

      await store.patchConnection({
        ...connection,
        secretStorage: "plaintext",
        plaintextSecret: {
          accessKeyId: "minioadmin",
          secretAccessKey: "minioadmin",
          disclosureAcceptedAt: new Date().toISOString(),
        },
      });

      const raw = await readFile(temp.paths.configFile, "utf8");
      expect(raw).toContain("schemaVersion");
      expect(raw).toContain("disclosureAcceptedAt");
      expect((await stat(temp.paths.configFile)).mode & 0o777).toBe(0o600);
    });

    it("persists versioned safeStorage ciphertext in schema 2", async () => {
      const store = await openStore();
      const connection = await store.upsertConnection(createConnectionInput());

      await store.patchConnection({
        ...connection,
        secretStorage: "safe-storage",
        safeStorageSecret: { version: 1, ciphertext },
      });

      const raw = await readFile(temp.paths.configFile, "utf8");
      expect(raw).toContain("schemaVersion = 2");
      expect(raw).toContain(ciphertext);

      const loaded = await new ConfigStore(temp.paths).load();
      expect(loaded.connections[0]).toEqual(
        expect.objectContaining({
          secretStorage: "safe-storage",
          safeStorageSecret: { version: 1, ciphertext },
          plaintextSecret: undefined,
        }),
      );
    });
  });
});
