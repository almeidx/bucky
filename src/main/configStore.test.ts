import { chmod, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it, vi } from "vitest";
import { ConfigStore } from "./configStore.js";
import type { AppPaths } from "./paths.js";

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

  it("repairs malformed restored connection ids", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1

[[connections]]
id = 123
displayName = "Numeric"

[[connections]]
id = " "
displayName = "Blank"

[[connections]]
id = " conn_spaced "
displayName = "Spaced"

[[connections]]
id = "conn_valid"
displayName = "Valid"
`,
      );

      const store = new ConfigStore(paths);
      const loaded = await store.load();
      const [numeric, blank, spaced, valid] = loaded.connections;

      expect(loaded.connections).toHaveLength(4);
      expect(numeric?.displayName).toBe("Numeric");
      expect(blank?.displayName).toBe("Blank");
      expect(spaced?.displayName).toBe("Spaced");
      expect(valid?.displayName).toBe("Valid");
      expect(numeric?.id).toEqual(expect.any(String));
      expect(blank?.id).toEqual(expect.any(String));
      expect(numeric?.id).not.toBe("123");
      expect(blank?.id).not.toBe(" ");
      expect(spaced?.id).toBe("conn_spaced");
      expect(valid?.id).toBe("conn_valid");
      expect(new Set(loaded.connections.map((connection) => connection.id)).size).toBe(4);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("deduplicates restored connection ids while preserving the first connection", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1

[[connections]]
id = "conn_duplicate"
displayName = "Primary"
endpoint = "https://primary.example.test"

[[connections]]
id = " conn_duplicate "
displayName = "Secondary"
endpoint = "https://secondary.example.test"
`,
      );

      const store = new ConfigStore(paths);
      const loaded = await store.load();
      const [primary, secondary] = loaded.connections;

      expect(loaded.connections).toHaveLength(2);
      expect(primary).toEqual(
        expect.objectContaining({
          id: "conn_duplicate",
          displayName: "Primary",
          endpoint: "https://primary.example.test",
        }),
      );
      expect(secondary).toEqual(
        expect.objectContaining({
          displayName: "Secondary",
          endpoint: "https://secondary.example.test",
        }),
      );
      expect(secondary?.id).toEqual(expect.any(String));
      expect(secondary?.id).not.toBe("conn_duplicate");
      expect(new Set(loaded.connections.map((connection) => connection.id)).size).toBe(2);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("retries generated connection ids when deduplicating restored collisions", async () => {
    const duplicateUuid =
      "00000000-0000-4000-8000-000000000011" satisfies `${string}-${string}-${string}-${string}-${string}`;
    const generatedUuid =
      "00000000-0000-4000-8000-000000000012" satisfies `${string}-${string}-${string}-${string}-${string}`;
    const randomUUID = vi
      .spyOn(crypto, "randomUUID")
      .mockReturnValueOnce(duplicateUuid)
      .mockReturnValueOnce(generatedUuid);
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1

[[connections]]
id = "${duplicateUuid}"
displayName = "Primary"
endpoint = "https://primary.example.test"

[[connections]]
id = "${duplicateUuid}"
displayName = "Secondary"
endpoint = "https://secondary.example.test"
`,
      );

      const store = new ConfigStore(paths);
      const loaded = await store.load();

      expect(loaded.connections.map((connection) => connection.id)).toEqual([
        duplicateUuid,
        generatedUuid,
      ]);
      expect(loaded.connections[1]).toEqual(
        expect.objectContaining({
          displayName: "Secondary",
          endpoint: "https://secondary.example.test",
        }),
      );
      expect(randomUUID).toHaveBeenCalledTimes(2);
    } finally {
      randomUUID.mockRestore();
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

  it("normalizes restored validation results before renderer exposure", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1

[[connections]]
displayName = "Validation"
lastValidation = { ok = false, checkedAt = "2026-06-06T00:00:00.000Z", message = "Authorization: secret-header", diagnostics = [{ raw = "aws_secret_access_key = raw-secret" }], buckets = [{ name = "logs" }], error = { category = "access-denied", title = " Denied ", message = " AWSAccessKeyId=RAWKEY ", hint = " Authorization: secret-header ", redactedDetail = " X-Amz-Signature=rawsig ", httpStatus = 999, providerRequestId = " REQ-1 ", retryCount = -1, correctRegion = " eu-west-1 " } }

[[connections]]
displayName = "Malformed Validation"
lastValidation = { ok = false, checkedAt = "2026-06-06T00:00:00.000Z" }

[[connections]]
displayName = "Invalid Timestamp Validation"
lastValidation = { ok = true, checkedAt = "not-a-date", message = "Connected" }

[[connections]]
displayName = "Array Error Validation"
lastValidation = { ok = true, checkedAt = "2026-06-06T00:00:00.000Z", message = "Connected", error = [] }

[[connections]]
displayName = "Invalid Error Validation"
lastValidation = { ok = false, checkedAt = "2026-06-06T00:00:00.000Z", message = "Failed", error = { category = "invalid", title = "Denied", message = "No", hint = "Retry" } }

[[connections]]
displayName = "Valid Provider Error Validation"
lastValidation = { ok = false, checkedAt = "2026-06-06T00:00:00.000Z", message = "Slow Down", error = { category = "throttling", title = " Slow down ", message = " Retry later ", hint = " Back off ", redactedDetail = " ", httpStatus = 503, providerRequestId = 123, retryCount = 2, correctRegion = "" } }

[[connections]]
displayName = "Incomplete Error Validation"
lastValidation = { ok = false, checkedAt = "2026-06-06T00:00:00.000Z", message = "Failed", error = { category = "access-denied", title = " ", message = "No", hint = "Retry" } }
`,
      );

      const store = new ConfigStore(paths);
      const loaded = await store.load();
      const validation = loaded.connections[0]?.lastValidation;

      expect(validation).toEqual({
        ok: false,
        checkedAt: "2026-06-06T00:00:00.000Z",
        message: "Authorization: [REDACTED]",
        error: {
          category: "access-denied",
          title: "Denied",
          message: "AWSAccessKeyId=[REDACTED]",
          hint: "Authorization: [REDACTED]",
          redactedDetail: "X-Amz-Signature=[REDACTED]",
          httpStatus: undefined,
          providerRequestId: "REQ-1",
          retryCount: undefined,
          correctRegion: "eu-west-1",
        },
      });
      expect(validation).not.toHaveProperty("diagnostics");
      expect(validation).not.toHaveProperty("buckets");
      expect(loaded.connections[1]?.lastValidation).toBeUndefined();
      expect(loaded.connections[2]?.lastValidation).toBeUndefined();
      expect(loaded.connections[3]?.lastValidation).toEqual({
        ok: true,
        checkedAt: "2026-06-06T00:00:00.000Z",
        message: "Connected",
      });
      expect(loaded.connections[4]?.lastValidation).toEqual({
        ok: false,
        checkedAt: "2026-06-06T00:00:00.000Z",
        message: "Failed",
      });
      expect(loaded.connections[5]?.lastValidation).toEqual({
        ok: false,
        checkedAt: "2026-06-06T00:00:00.000Z",
        message: "Slow Down",
        error: {
          category: "throttling",
          title: "Slow down",
          message: "Retry later",
          hint: "Back off",
          redactedDetail: undefined,
          httpStatus: 503,
          providerRequestId: undefined,
          retryCount: 2,
          correctRegion: undefined,
        },
      });
      expect(loaded.connections[6]?.lastValidation).toEqual({
        ok: false,
        checkedAt: "2026-06-06T00:00:00.000Z",
        message: "Failed",
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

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
      expect(created.pinnedBuckets).toEqual(["logs"]);

      const updated = await store.upsertConnection({
        id: created.id,
        provider: "obsolete-provider",
        addressing: "website",
        region: "eu-west-1",
        customCaBundlePath: 0,
        skipTlsVerify: "",
        acceptedHttpWarning: 1,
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

  it("normalizes preference setter inputs before persisting config", async () => {
    const { root, paths } = await makePaths();
    try {
      const store = new ConfigStore(paths);
      await store.load();

      await store.setDefaultDownloadDirectory(123, "yes");
      expect(store.snapshot.defaultDownloadDirectory).toBeUndefined();
      expect(store.snapshot.alwaysAskDownloadDirectory).toBe(false);

      await store.setDefaultDownloadDirectory("", 0);
      expect(store.snapshot.defaultDownloadDirectory).toBeUndefined();
      expect(store.snapshot.alwaysAskDownloadDirectory).toBe(false);

      await store.setDefaultDownloadDirectory("/tmp/downloads", 1);
      expect(store.snapshot.defaultDownloadDirectory).toBe("/tmp/downloads");
      expect(store.snapshot.alwaysAskDownloadDirectory).toBe(false);

      await store.setDefaultDownloadDirectory("/tmp/downloads", true);
      expect(store.snapshot.defaultDownloadDirectory).toBe("/tmp/downloads");
      expect(store.snapshot.alwaysAskDownloadDirectory).toBe(true);

      await store.setRowSoftCeiling("9000");
      expect(store.snapshot.rowSoftCeiling).toBe(9000);

      await store.setRowSoftCeiling(true);
      expect(store.snapshot.rowSoftCeiling).toBe(9000);

      await store.setRowSoftCeiling(["12000"]);
      expect(store.snapshot.rowSoftCeiling).toBe(9000);

      await store.setRowSoftCeiling({ value: 12000 });
      expect(store.snapshot.rowSoftCeiling).toBe(9000);

      await expect(store.setVerboseLogging("enabled")).resolves.toBe(false);
      expect(store.snapshot.verboseLogging).toBe(false);

      await expect(store.setVerboseLogging(true)).resolves.toBe(true);
      expect(store.snapshot.verboseLogging).toBe(true);

      await expect(store.setVerboseLogging("")).resolves.toBe(false);
      expect(store.snapshot.verboseLogging).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

async function makePaths(): Promise<{ root: string; paths: AppPaths }> {
  const root = await mkdtemp(join(tmpdir(), "bucky-config-"));
  return {
    root,
    paths: {
      configDir: root,
      stateDir: root,
      logDir: root,
      tempDir: root,
      configFile: join(root, "config.toml"),
      stateFile: join(root, "state.json"),
      partialRegistryFile: join(root, "partials.json"),
    },
  };
}
