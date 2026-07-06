import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  discoverImportCandidates,
  loadImportMaterial,
  loadImportMaterialFromDiscovery,
} from "./importers.js";

describe("import material loading", () => {
  it("loads AWS secret material from config-only profiles", async () => {
    const previousHome = process.env.HOME;
    const root = await mkdtemp(join(tmpdir(), "bucky-imports-"));
    process.env.HOME = root;
    try {
      await mkdir(join(root, ".aws"), { recursive: true });
      await writeFile(
        join(root, ".aws", "config"),
        `
[profile config-only]
region = us-west-2
endpoint_url = HTTP://127.0.0.1:9000
aws_access_key_id = CONFIG_ACCESS
aws_secret_access_key = config-secret
aws_session_token = config-token
`,
      );

      const discovery = await discoverImportCandidates();
      const material = await loadImportMaterialFromDiscovery(discovery, "aws:config-only");

      expect(discovery.awsReadable).toBe(true);
      expect(discovery.candidates[0]).toEqual(
        expect.objectContaining({
          hasSecret: true,
          maskedAccessKeyId: "CONF...CESS",
          requiresHttpWarning: true,
        }),
      );
      expect(discovery.candidates[0]?.endpoint).toBe("HTTP://127.0.0.1:9000");
      expect(material?.secret).toEqual({
        accessKeyId: "CONFIG_ACCESS",
        secretAccessKey: "config-secret",
        sessionToken: "config-token",
      });
    } finally {
      process.env.HOME = previousHome;
      await rm(root, { recursive: true, force: true });
    }
  });

  it("loads direct AWS material from credentials-only profiles", async () => {
    const previousHome = process.env.HOME;
    const root = await mkdtemp(join(tmpdir(), "bucky-imports-credentials-"));
    process.env.HOME = root;
    try {
      await mkdir(join(root, ".aws"), { recursive: true });
      await writeFile(
        join(root, ".aws", "credentials"),
        `
[default]
aws_access_key_id = DEFAULT_ACCESS
aws_secret_access_key = default-secret
aws_session_token = default-token
region = eu-west-2
`,
      );

      const discovery = await discoverImportCandidates();
      const material = await loadImportMaterial("aws:default");

      expect(discovery.awsReadable).toBe(true);
      expect(discovery.candidates[0]).toEqual(
        expect.objectContaining({
          hasSecret: true,
          maskedAccessKeyId: "DEFA...CESS",
          region: "eu-west-2",
        }),
      );
      expect(material?.secret).toEqual({
        accessKeyId: "DEFAULT_ACCESS",
        secretAccessKey: "default-secret",
        sessionToken: "default-token",
      });
    } finally {
      process.env.HOME = previousHome;
      await rm(root, { recursive: true, force: true });
    }
  });

  it("discovers metadata-only import sources without secret-backed HTTP warnings", async () => {
    const previousHome = process.env.HOME;
    const root = await mkdtemp(join(tmpdir(), "bucky-imports-metadata-only-"));
    process.env.HOME = root;
    try {
      await mkdir(join(root, ".aws"), { recursive: true });
      await mkdir(join(root, ".config", "rclone"), { recursive: true });
      await writeFile(
        join(root, ".aws", "config"),
        `
[profile virtual]
region = us-east-2
endpoint_url = http://127.0.0.1:9000
s3_addressing_style = virtual
`,
      );
      await writeFile(
        join(root, ".config", "rclone", "rclone.conf"),
        `
[public]
type = s3
endpoint = https://objects.example.test
region = eu-central-1
force_path_style = false
`,
      );

      const discovery = await discoverImportCandidates();
      const awsMaterial = await loadImportMaterialFromDiscovery(discovery, "aws:virtual");
      const rcloneMaterial = await loadImportMaterialFromDiscovery(discovery, "rclone:public");

      expect(discovery.candidates).toEqual([
        expect.objectContaining({
          id: "aws:virtual",
          addressing: "virtual",
          hasSecret: false,
          maskedAccessKeyId: undefined,
          requiresHttpWarning: false,
        }),
        expect.objectContaining({
          id: "rclone:public",
          displayName: "public",
          addressing: undefined,
          hasSecret: false,
          maskedAccessKeyId: undefined,
          requiresHttpWarning: false,
        }),
      ]);
      expect(awsMaterial?.secret).toEqual({
        accessKeyId: "",
        secretAccessKey: "",
        sessionToken: undefined,
      });
      expect(rcloneMaterial?.secret).toEqual({
        accessKeyId: "",
        secretAccessKey: "",
        sessionToken: undefined,
      });
    } finally {
      process.env.HOME = previousHome;
      await rm(root, { recursive: true, force: true });
    }
  });
});
