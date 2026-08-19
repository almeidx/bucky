import { describe, expect, it } from "vitest";
import { loadRestoredConfig, useTempConfigDir } from "./configStoreTestHarness.js";

const temp = useTempConfigDir();
const ciphertext = Buffer.from("encrypted-secret").toString("base64");

describe("ConfigStore restored config normalization", () => {
  describe("preferences", () => {
    it.each([
      { label: "a boolean", source: "true", expected: 250_000 },
      { label: "an array", source: "[12000]", expected: 250_000 },
      { label: "an object", source: "{ value = 12000 }", expected: 250_000 },
      { label: "a numeric string", source: '"12000"', expected: 12_000 },
      { label: "a non-numeric string", source: '"not-a-number"', expected: 250_000 },
    ])("resolves a restored row soft ceiling given $label", async ({ source, expected }) => {
      const loaded = await loadRestoredConfig(
        temp.paths,
        `
schemaVersion = 1
rowSoftCeiling = ${source}
`,
      );

      expect(loaded.rowSoftCeiling).toBe(expected);
    });
  });

  describe("connection fields", () => {
    it("preserves supported restored connection fields while normalizing collections", async () => {
      const loaded = await loadRestoredConfig(
        temp.paths,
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
    });

    it("trims restored connection metadata and repairs blank required labels", async () => {
      const loaded = await loadRestoredConfig(
        temp.paths,
        `
schemaVersion = 1

[[connections]]
displayName = " "
endpoint = " https://objects.example.test "
region = " "
maskedAccessKeyId = " AKIA...TEST "
`,
      );
      const connection = loaded.connections[0]!;

      expect(connection.displayName).toBe("Untitled connection");
      expect(connection.endpoint).toBe("https://objects.example.test");
      expect(connection.region).toBe("us-east-1");
      expect(connection.maskedAccessKeyId).toBe("AKIA...TEST");
    });

    it("drops non-object restored connection entries", async () => {
      const loaded = await loadRestoredConfig(
        temp.paths,
        `
schemaVersion = 1
connections = [
  "not-a-connection",
  { displayName = "Inline", provider = "minio", endpoint = "http://127.0.0.1:9000", region = "us-east-1", addressing = "path", maskedAccessKeyId = "mini...dmin", skipTlsVerify = false, acceptedHttpWarning = true, pinnedBuckets = ["logs"], bucketRegions = { logs = "us-east-1" }, status = "verified", secretStorage = "keyring", createdAt = "2026-06-06T00:00:00.000Z", updatedAt = "2026-06-06T00:00:00.000Z" },
  []
]
`,
      );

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
    });

    it("drops restored loading connection status", async () => {
      const loaded = await loadRestoredConfig(
        temp.paths,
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
    });
  });

  describe("connection timestamps", () => {
    it.each([
      {
        label: "non-string",
        createdAtSource: "123",
        updatedAtSource: "true",
        rejected: [123, true] as unknown[],
      },
      {
        label: "blank",
        createdAtSource: '" "',
        updatedAtSource: '""',
        rejected: [" ", ""] as unknown[],
      },
      {
        label: "unparsable",
        createdAtSource: '"not-a-date"',
        updatedAtSource: '"still-not-a-date"',
        rejected: ["not-a-date", "still-not-a-date"] as unknown[],
      },
    ])(
      "repairs $label restored connection timestamps",
      async ({ createdAtSource, updatedAtSource, rejected }) => {
        const loaded = await loadRestoredConfig(
          temp.paths,
          `
schemaVersion = 1

[[connections]]
displayName = "Malformed Time"
createdAt = ${createdAtSource}
updatedAt = ${updatedAtSource}
`,
        );
        const connection = loaded.connections[0];

        expect(connection?.createdAt).toEqual(expect.any(String));
        expect(connection?.updatedAt).toEqual(expect.any(String));
        expect(connection?.createdAt as unknown).not.toBe(rejected[0]);
        expect(connection?.updatedAt as unknown).not.toBe(rejected[1]);
      },
    );

    it("keeps valid restored connection timestamps", async () => {
      const loaded = await loadRestoredConfig(
        temp.paths,
        `
schemaVersion = 1

[[connections]]
displayName = "Valid Time"
createdAt = "2026-06-06T00:00:00.000Z"
updatedAt = "2026-06-06T00:01:00.000Z"
`,
      );
      const connection = loaded.connections[0];

      expect(connection?.createdAt).toBe("2026-06-06T00:00:00.000Z");
      expect(connection?.updatedAt).toBe("2026-06-06T00:01:00.000Z");
    });
  });

  describe("connection ids", () => {
    it("repairs malformed restored connection ids", async () => {
      const loaded = await loadRestoredConfig(
        temp.paths,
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
    });

    it("deduplicates restored connection ids while preserving the first connection", async () => {
      const loaded = await loadRestoredConfig(
        temp.paths,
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
    });
  });

  describe("plaintext secrets", () => {
    it("normalizes restored plaintext fallback secrets and drops malformed ones", async () => {
      const loaded = await loadRestoredConfig(
        temp.paths,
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
      const byName = (name: string) =>
        loaded.connections.find((connection) => connection.displayName === name);

      expect(byName("Disclosed")).toEqual(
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
      expect(byName("Malformed")).toEqual(
        expect.objectContaining({
          secretStorage: "keyring",
          plaintextSecret: undefined,
        }),
      );
      expect(byName("Invalid Disclosure")).toEqual(
        expect.objectContaining({
          secretStorage: "keyring",
          plaintextSecret: undefined,
        }),
      );
      expect(byName("Invalid Session Expiry")).toEqual(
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
    });

    it("does not restore plaintext storage without a disclosed plaintext secret", async () => {
      const loaded = await loadRestoredConfig(
        temp.paths,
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
    });
  });

  describe("safeStorage secrets", () => {
    it("accepts safeStorage ciphertext from schema 1 during upgrade", async () => {
      const loaded = await loadRestoredConfig(
        temp.paths,
        `
schemaVersion = 1

[[connections]]
displayName = "Migrated"
secretStorage = "safe-storage"
safeStorageSecret = { version = 1, ciphertext = "${ciphertext}" }
`,
      );

      expect(loaded.schemaVersion).toBe(2);
      expect(loaded.connections[0]).toEqual(
        expect.objectContaining({
          secretStorage: "safe-storage",
          safeStorageSecret: { version: 1, ciphertext },
        }),
      );
    });

    it("drops malformed ciphertext and lets disclosed plaintext take precedence", async () => {
      const loaded = await loadRestoredConfig(
        temp.paths,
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
    });
  });

  describe("validation results", () => {
    it("normalizes restored validation results before renderer exposure", async () => {
      const loaded = await loadRestoredConfig(
        temp.paths,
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
    });
  });
});
