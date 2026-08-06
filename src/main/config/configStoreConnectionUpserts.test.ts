import { rm } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { ConfigStore } from "./configStore.js";
import { makePaths } from "./configStoreTestHarness.js";

describe("ConfigStore connection upserts", () => {
  it("normalizes create and update inputs before persisting connection metadata", async () => {
    const { root, paths } = await makePaths();
    try {
      const store = new ConfigStore(paths);
      await store.load();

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
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("inserts and persists patched connections that are not already tracked", async () => {
    const { root, paths } = await makePaths();
    try {
      const store = new ConfigStore(paths);
      await store.load();

      const created = await store.upsertConnection({
        displayName: "Primary",
        provider: "minio",
        endpoint: "http://localhost:9000",
        region: "us-east-1",
        addressing: "path",
        skipTlsVerify: false,
        acceptedHttpWarning: true,
        acceptedTlsWarning: false,
        pinnedBuckets: ["logs"],
        secret: {
          accessKeyId: "AKIA_PRIMARY",
          secretAccessKey: "secret",
        },
      });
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

      const reloaded = new ConfigStore(paths);
      await reloaded.load();
      expect(reloaded.findConnection(patched.id)).toEqual(expectedPatched);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects update-shaped upserts for unknown connection ids", async () => {
    const { root, paths } = await makePaths();
    try {
      const store = new ConfigStore(paths);
      await store.load();

      await expect(
        store.upsertConnection({
          id: "missing",
          endpoint: "https://objects.example.test",
        } as unknown as Parameters<ConfigStore["upsertConnection"]>[0]),
      ).rejects.toThrow("Connection not found.");
      expect(store.snapshot.connections).toEqual([]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("clears an existing custom CA bundle path when updates explicitly set it empty", async () => {
    const { root, paths } = await makePaths();
    try {
      const store = new ConfigStore(paths);
      await store.load();

      const created = await store.upsertConnection({
        displayName: "Self signed",
        provider: "minio",
        endpoint: "https://localhost:9000",
        region: "us-east-1",
        addressing: "path",
        customCaBundlePath: "/tmp/minio-ca.pem",
        skipTlsVerify: false,
        acceptedHttpWarning: false,
        acceptedTlsWarning: false,
        pinnedBuckets: [],
        secret: {
          accessKeyId: "AKIA_CA",
          secretAccessKey: "secret",
        },
      });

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
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
