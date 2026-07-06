import { rm, writeFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { ConfigStore } from "./configStore.js";
import { makePaths } from "./configStoreTestHarness.js";

describe("ConfigStore validation normalization", () => {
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
});
