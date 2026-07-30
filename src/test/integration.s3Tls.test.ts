import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ConfigStore } from "../main/config/configStore.js";
import { Logger } from "../main/logging/logger.js";
import { S3Adapter } from "../main/s3/s3Adapter.js";
import { SecretStore } from "../main/security/secretStore.js";
import {
  createIntegrationPaths,
  reportIntegrationSkip,
  tlsRequired,
} from "./integrationS3TestHarness.js";

describe.skipIf(reportIntegrationSkip("MinIO/S3 TLS integration", tlsRequired))(
  "MinIO/S3 TLS integration",
  () => {
    it("validates self-signed HTTPS with a custom CA and explicit skip-TLS fallback", async () => {
      const endpoint = process.env.BUCKY_TEST_S3_ENDPOINT!;
      const accessKeyId = process.env.BUCKY_TEST_S3_ACCESS_KEY!;
      const secretAccessKey = process.env.BUCKY_TEST_S3_SECRET_KEY!;
      const region = process.env.BUCKY_TEST_S3_REGION ?? "us-east-1";
      const bucket = process.env.BUCKY_TEST_S3_BUCKET!;
      const customCaBundlePath = process.env.BUCKY_TEST_S3_CUSTOM_CA_BUNDLE!;
      const root = await mkdtemp(join(tmpdir(), "bucky-s3-tls-"));
      const paths = await createIntegrationPaths(root);

      try {
        const configStore = new ConfigStore(paths);
        await configStore.load();
        const customCaConnection = await configStore.upsertConnection({
          displayName: "Local MinIO TLS CA",
          provider: "minio",
          endpoint,
          region,
          addressing: "path",
          customCaBundlePath,
          skipTlsVerify: false,
          acceptedHttpWarning: true,
          acceptedTlsWarning: false,
          pinnedBuckets: [bucket],
          secret: { accessKeyId, secretAccessKey },
        });
        await configStore.patchConnection({
          ...customCaConnection,
          secretStorage: "plaintext",
          plaintextSecret: {
            accessKeyId,
            secretAccessKey,
            disclosureAcceptedAt: new Date().toISOString(),
          },
        });
        const skipTlsConnection = await configStore.upsertConnection({
          displayName: "Local MinIO TLS Skip",
          provider: "minio",
          endpoint,
          region,
          addressing: "path",
          skipTlsVerify: true,
          acceptedHttpWarning: true,
          acceptedTlsWarning: true,
          pinnedBuckets: [bucket],
          secret: { accessKeyId, secretAccessKey },
        });
        await configStore.patchConnection({
          ...skipTlsConnection,
          secretStorage: "plaintext",
          plaintextSecret: {
            accessKeyId,
            secretAccessKey,
            disclosureAcceptedAt: new Date().toISOString(),
          },
        });
        const secretStore = new SecretStore(configStore);
        const logger = new Logger(paths);
        const adapter = new S3Adapter(configStore, secretStore, logger);

        await expect(adapter.testConnection(customCaConnection.id)).resolves.toMatchObject({
          ok: true,
        });
        await expect(adapter.headBucket(customCaConnection.id, bucket)).resolves.toBeUndefined();
        await expect(adapter.testConnection(skipTlsConnection.id)).resolves.toMatchObject({
          ok: true,
        });
        await expect(adapter.headBucket(skipTlsConnection.id, bucket)).resolves.toBeUndefined();
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });
  },
);
