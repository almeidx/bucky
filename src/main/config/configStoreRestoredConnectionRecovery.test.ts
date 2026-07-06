import { rm, writeFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { ConfigStore } from "./configStore.js";
import { makePaths } from "./configStoreTestHarness.js";

describe("ConfigStore restored connection recovery", () => {
  it("drops non-object restored connection entries", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1
connections = [
  "not-a-connection",
  { displayName = "Inline", provider = "minio", endpoint = "http://127.0.0.1:9000", region = "us-east-1", addressing = "path", maskedAccessKeyId = "mini...dmin", skipTlsVerify = false, acceptedHttpWarning = true, pinnedBuckets = ["logs"], bucketRegions = { logs = "us-east-1" }, status = "verified", secretStorage = "keyring", createdAt = "2026-06-06T00:00:00.000Z", updatedAt = "2026-06-06T00:00:00.000Z" },
  []
]
`,
      );

      const store = new ConfigStore(paths);
      const loaded = await store.load();

      expect(loaded.connections).toHaveLength(1);
      expect(loaded.connections[0]).toEqual(
        expect.objectContaining({
          displayName: "Inline",
          provider: "minio",
          endpoint: "http://127.0.0.1:9000",
          pinnedBuckets: ["logs"],
          bucketRegions: { logs: "us-east-1" },
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("drops restored loading connection status", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1

[[connections]]
displayName = "Was Loading"
status = "loading"

[[connections]]
displayName = "Still Error"
status = "error"
`,
      );

      const store = new ConfigStore(paths);
      const loaded = await store.load();

      expect(loaded.connections[0]).toEqual(
        expect.objectContaining({
          displayName: "Was Loading",
          status: "unverified",
        }),
      );
      expect(loaded.connections[1]).toEqual(
        expect.objectContaining({
          displayName: "Still Error",
          status: "error",
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("repairs malformed restored connection timestamps", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1

[[connections]]
displayName = "Malformed Time"
createdAt = 123
updatedAt = true

[[connections]]
displayName = "Blank Time"
createdAt = " "
updatedAt = ""

[[connections]]
displayName = "Invalid Time"
createdAt = "not-a-date"
updatedAt = "still-not-a-date"

[[connections]]
displayName = "Valid Time"
createdAt = "2026-06-06T00:00:00.000Z"
updatedAt = "2026-06-06T00:01:00.000Z"
`,
      );

      const store = new ConfigStore(paths);
      const loaded = await store.load();
      const [malformed, blank, invalid, valid] = loaded.connections;

      expect(malformed?.createdAt).toEqual(expect.any(String));
      expect(malformed?.updatedAt).toEqual(expect.any(String));
      expect(malformed?.createdAt).not.toBe(123);
      expect(malformed?.updatedAt).not.toBe(true);
      expect(blank?.createdAt).toEqual(expect.any(String));
      expect(blank?.updatedAt).toEqual(expect.any(String));
      expect(blank?.createdAt).not.toBe(" ");
      expect(blank?.updatedAt).not.toBe("");
      expect(invalid?.createdAt).toEqual(expect.any(String));
      expect(invalid?.updatedAt).toEqual(expect.any(String));
      expect(invalid?.createdAt).not.toBe("not-a-date");
      expect(invalid?.updatedAt).not.toBe("still-not-a-date");
      expect(valid?.createdAt).toBe("2026-06-06T00:00:00.000Z");
      expect(valid?.updatedAt).toBe("2026-06-06T00:01:00.000Z");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
