import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  discoverImportCandidates,
  loadImportMaterialFromDiscovery,
  parseIni,
  sourceFileLabel,
} from "./importers.js";

describe("import parser", () => {
  it("parses AWS profile sections and key values", () => {
    const sections = parseIni(`
	orphan = ignored
	[default]
	aws_access_key_id = AKIA_TEST
	malformed-line

	[profile prod]
	region = eu-west-1
	endpoint_url = https://s3.example.test
`);
    expect(sections.map((section) => section.name)).toEqual(["default", "prod"]);
    expect(sections[1]?.values.region).toBe("eu-west-1");
    expect(sections[0]?.values).toEqual({ aws_access_key_id: "AKIA_TEST" });
  });

  it("discovers AWS and rclone candidates from readable config files", async () => {
    const previousHome = process.env.HOME;
    const root = await mkdtemp(join(tmpdir(), "bucky-imports-"));
    process.env.HOME = root;
    try {
      await mkdir(join(root, ".aws"), { recursive: true });
      await mkdir(join(root, ".config", "rclone"), { recursive: true });
      await writeFile(
        join(root, ".aws", "config"),
        `
[profile prod]
region = eu-west-1
endpoint_url = https://s3.example.test
s3_addressing_style = path_style
`,
      );
      await writeFile(
        join(root, ".aws", "credentials"),
        `
[prod]
aws_access_key_id = AKIA_PROD_ACCESS
aws_secret_access_key = prod-secret
aws_session_token = prod-token
`,
      );
      await writeFile(
        join(root, ".config", "rclone", "rclone.conf"),
        `
[backups]
type = s3
provider = Minio
endpoint = http://127.0.0.1:9000
access_key_id = minioadmin
secret_access_key = minioadmin
force_path_style = true
`,
      );

      const discovery = await discoverImportCandidates();
      const awsMaterial = await loadImportMaterialFromDiscovery(discovery, "aws:prod");
      const rcloneMaterial = await loadImportMaterialFromDiscovery(discovery, "rclone:backups");

      expect(discovery.awsReadable).toBe(true);
      expect(discovery.rcloneReadable).toBe(true);
      expect(discovery.candidates.map((candidate) => candidate.id)).toEqual([
        "aws:prod",
        "rclone:backups",
      ]);
      expect(discovery.candidates[0]).toEqual(
        expect.objectContaining({
          addressing: "path",
          endpoint: "https://s3.example.test",
          hasSecret: true,
          maskedAccessKeyId: "AKIA...CESS",
          provider: "custom",
        }),
      );
      expect(awsMaterial?.secret).toEqual({
        accessKeyId: "AKIA_PROD_ACCESS",
        secretAccessKey: "prod-secret",
        sessionToken: "prod-token",
      });
      expect(rcloneMaterial?.candidate.displayName).toBe("Minio backups");
      expect(rcloneMaterial?.candidate.provider).toBe("minio");
      expect(rcloneMaterial?.candidate.requiresHttpWarning).toBe(true);
      expect(rcloneMaterial?.secret?.secretAccessKey).toBe("minioadmin");
      expect(sourceFileLabel(join(root, ".config", "rclone", "rclone.conf"))).toBe("rclone.conf");
    } finally {
      process.env.HOME = previousHome;
      await rm(root, { recursive: true, force: true });
    }
  });
});
