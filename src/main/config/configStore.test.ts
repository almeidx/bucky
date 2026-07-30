import { chmod, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "smol-toml";
import { describe, expect, it, vi } from "vitest";
import { defaultConfig } from "../../shared/model.js";
import { ConfigStore } from "./configStore.js";
import { makePaths } from "./configStoreTestHarness.js";

describe("ConfigStore", () => {
  it("writes versioned TOML and preserves plaintext fallback disclosure", async () => {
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
        pinnedBuckets: ["bucket"],
        secret: {
          accessKeyId: "minioadmin",
          secretAccessKey: "minioadmin",
        },
      });
      await store.patchConnection({
        ...connection,
        secretStorage: "plaintext",
        plaintextSecret: {
          accessKeyId: "minioadmin",
          secretAccessKey: "minioadmin",
          disclosureAcceptedAt: new Date().toISOString(),
        },
      });
      const raw = await readFile(paths.configFile, "utf8");
      expect(raw).toContain("schemaVersion");
      expect(raw).toContain("disclosureAcceptedAt");
      expect((await stat(paths.configFile)).mode & 0o777).toBe(0o600);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("normalizes legacy TOML, updates connections, and persists preferences", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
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
      const store = new ConfigStore(paths);

      const loaded = await store.load();
      const legacy = loaded.connections[0]!;
      expect(loaded.schemaVersion).toBe(1);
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

      const created = await store.upsertConnection({
        displayName: "Local",
        provider: "minio",
        endpoint: "http://localhost:9000",
        region: "us-east-1",
        addressing: "path",
        skipTlsVerify: false,
        acceptedHttpWarning: true,
        acceptedTlsWarning: false,
        pinnedBuckets: [],
        secret: {
          accessKeyId: "minioadmin",
          secretAccessKey: "minioadmin",
        },
      });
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
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("ignores unsupported future config schemas without rewriting the file on load", async () => {
    const { root, paths } = await makePaths();
    try {
      const futureConfig = `
schemaVersion = 2
rowSoftCeiling = 5000
secretAccessKey = "must-not-load"

[[connections]]
displayName = "Future"
endpoint = "https://future.example.test"
plaintextSecret = { accessKeyId = "AKIA_FUTURE", secretAccessKey = "future-secret", disclosureAcceptedAt = "2026-06-06T00:00:00.000Z" }
`;
      await writeFile(paths.configFile, futureConfig);

      const store = new ConfigStore(paths);
      const loaded = await store.load();

      expect(loaded).toEqual(
        expect.objectContaining({
          schemaVersion: 1,
          rowSoftCeiling: 250_000,
          connections: [],
        }),
      );
      expect(await readFile(paths.configFile, "utf8")).toBe(futureConfig);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("repairs permissive existing config file permissions after load", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1
rowSoftCeiling = 9000
`,
      );
      await chmod(paths.configFile, 0o644);

      const store = new ConfigStore(paths);
      const loaded = await store.load();

      expect(loaded.rowSoftCeiling).toBe(9000);
      expect((await stat(paths.configFile)).mode & 0o777).toBe(0o600);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("preserves an unparsable config file instead of overwriting it with defaults", async () => {
    const { root, paths } = await makePaths();
    try {
      const corruptContent = "[[connections]\nnot toml";
      await writeFile(paths.configFile, corruptContent);
      const logger = { warn: vi.fn<(message: string, detail?: unknown) => void>() };
      const store = new ConfigStore(paths, logger);

      const loaded = await store.load();

      expect(loaded).toEqual(defaultConfig());
      await expect(readFile(paths.configFile, "utf8")).rejects.toMatchObject({ code: "ENOENT" });
      const entries = await readdir(root);
      const backups = entries.filter((name) => name.startsWith("config.toml.corrupt-"));
      expect(backups).toHaveLength(1);
      expect(await readFile(join(root, backups[0]!), "utf8")).toBe(corruptContent);
      expect(logger.warn).toHaveBeenCalled();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("still initializes defaults when the config file is missing", async () => {
    const { root, paths } = await makePaths();
    try {
      const store = new ConfigStore(paths);

      const loaded = await store.load();

      expect(loaded).toEqual(defaultConfig());
      const raw = await readFile(paths.configFile, "utf8");
      expect((parse(raw) as { schemaVersion: number }).schemaVersion).toBe(1);
      const entries = await readdir(root);
      expect(entries.some((name) => name.startsWith("config.toml.corrupt-"))).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("does not destroy config data when reading it fails with a non-ENOENT error", async () => {
    const { root, paths } = await makePaths();
    try {
      await mkdir(paths.configFile);
      const logger = { warn: vi.fn<(message: string, detail?: unknown) => void>() };
      const store = new ConfigStore(paths, logger);

      const loaded = await store.load();

      expect(loaded).toEqual(defaultConfig());
      const entries = await readdir(root);
      const preservedNames = entries.filter(
        (name) => name === "config.toml" || name.startsWith("config.toml.corrupt-"),
      );
      expect(preservedNames.length).toBeGreaterThan(0);
      for (const name of preservedNames) {
        expect((await stat(join(root, name))).isDirectory()).toBe(true);
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("serializes concurrent saves so no mutation is lost", async () => {
    const { root, paths } = await makePaths();
    try {
      const store = new ConfigStore(paths);
      await store.load();

      await Promise.all([
        store.upsertConnection({
          displayName: "Local",
          provider: "minio",
          endpoint: "http://localhost:9000",
          region: "us-east-1",
          addressing: "path",
          skipTlsVerify: false,
          acceptedHttpWarning: true,
          acceptedTlsWarning: false,
          pinnedBuckets: ["bucket"],
          secret: {
            accessKeyId: "minioadmin",
            secretAccessKey: "minioadmin",
          },
        }),
        store.setRowSoftCeiling(7500),
        store.setVerboseLogging(true),
      ]);

      const reloaded = new ConfigStore(paths);
      const loaded = await reloaded.load();

      expect(loaded.connections).toHaveLength(1);
      expect(loaded.connections[0]?.displayName).toBe("Local");
      expect(loaded.rowSoftCeiling).toBe(7500);
      expect(loaded.verboseLogging).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("retries a deferred corrupt-config backup before the next overwrite", async () => {
    const { root, paths } = await makePaths();
    try {
      const corruptContent = "[[connections]\nnot toml";
      await writeFile(paths.configFile, corruptContent);
      // Denying write on the containing directory makes the preserve-aside rename fail
      // with a real, transient-style EACCES instead of mocking fs.
      await chmod(root, 0o500);
      const logger = { warn: vi.fn<(message: string, detail?: unknown) => void>() };
      const store = new ConfigStore(paths, logger);

      const loaded = await store.load();
      await chmod(root, 0o700);

      expect(loaded).toEqual(defaultConfig());
      expect(await readFile(paths.configFile, "utf8")).toBe(corruptContent);

      await store.setVerboseLogging(true);

      const entries = await readdir(root);
      const backups = entries.filter((name) => name.startsWith("config.toml.corrupt-"));
      expect(backups).toHaveLength(1);
      expect(await readFile(join(root, backups[0]!), "utf8")).toBe(corruptContent);
      const rawConfig = await readFile(paths.configFile, "utf8");
      expect((parse(rawConfig) as { verboseLogging: boolean }).verboseLogging).toBe(true);
      expect(logger.warn).toHaveBeenCalledTimes(2);
    } finally {
      await chmod(root, 0o700).catch(() => undefined);
      await rm(root, { recursive: true, force: true });
    }
  });
});
