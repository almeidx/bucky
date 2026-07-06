import { rm, writeFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { ConfigStore } from "./configStore.js";
import { makePaths } from "./configStoreTestHarness.js";

describe("ConfigStore restored config normalization", () => {
  it("preserves supported restored connection fields while normalizing collections", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1
alwaysAskDownloadDirectory = "true"
verboseLogging = "true"

[[connections]]
displayName = "Supported"
provider = "wasabi"
endpoint = "https://s3.eu-central-1.wasabisys.com"
region = "eu-central-1"
addressing = "virtual"
skipTlsVerify = "true"
acceptedHttpWarning = "true"
status = "verified"
secretStorage = "keyring"
customCaBundlePath = "/tmp/custom-ca.pem"
pinnedBuckets = [" logs ", "logs", "reports", " "]
bucketRegions = { " logs " = " eu-west-1 ", reports = "us-east-1", empty = " ", badNumber = 123, badBoolean = true }
`,
      );

      const store = new ConfigStore(paths);
      const loaded = await store.load();
      const connection = loaded.connections[0]!;

      expect(loaded.alwaysAskDownloadDirectory).toBe(false);
      expect(loaded.verboseLogging).toBe(false);
      expect(connection.provider).toBe("wasabi");
      expect(connection.addressing).toBe("virtual");
      expect(connection.skipTlsVerify).toBe(false);
      expect(connection.acceptedHttpWarning).toBe(false);
      expect(connection.status).toBe("verified");
      expect(connection.secretStorage).toBe("keyring");
      expect(connection.customCaBundlePath).toBe("/tmp/custom-ca.pem");
      expect(connection.pinnedBuckets).toEqual(["logs", "reports"]);
      expect(connection.bucketRegions).toEqual({
        logs: "eu-west-1",
        reports: "us-east-1",
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("trims restored connection metadata and repairs blank required labels", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1

[[connections]]
displayName = " "
endpoint = " https://objects.example.test "
region = " "
maskedAccessKeyId = " AKIA...TEST "
`,
      );

      const store = new ConfigStore(paths);
      const loaded = await store.load();
      const connection = loaded.connections[0]!;

      expect(connection.displayName).toBe("Untitled connection");
      expect(connection.endpoint).toBe("https://objects.example.test");
      expect(connection.region).toBe("us-east-1");
      expect(connection.maskedAccessKeyId).toBe("AKIA...TEST");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("drops malformed restored row soft ceilings", async () => {
    const { root, paths } = await makePaths();
    try {
      const samples = [
        { source: "true", expected: 250_000 },
        { source: "[12000]", expected: 250_000 },
        { source: "{ value = 12000 }", expected: 250_000 },
        { source: '"12000"', expected: 12_000 },
        { source: '"not-a-number"', expected: 250_000 },
      ];

      for (const sample of samples) {
        await writeFile(
          paths.configFile,
          `
schemaVersion = 1
rowSoftCeiling = ${sample.source}
`,
        );

        const store = new ConfigStore(paths);
        const loaded = await store.load();

        expect(loaded.rowSoftCeiling).toBe(sample.expected);
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
