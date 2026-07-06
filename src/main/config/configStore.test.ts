import { chmod, readFile, rm, stat, writeFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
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
});
