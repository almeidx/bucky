import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { discoverImportCandidates, loadImportMaterialFromDiscovery } from "./importers.js";

describe("import profile discovery", () => {
  it("infers R2 provider profiles from AWS endpoints and rclone providers", async () => {
    const previousHome = process.env.HOME;
    const root = await mkdtemp(join(tmpdir(), "bucky-imports-r2-"));
    process.env.HOME = root;
    try {
      await mkdir(join(root, ".aws"), { recursive: true });
      await mkdir(join(root, ".config", "rclone"), { recursive: true });
      await writeFile(
        join(root, ".aws", "config"),
        `
[profile r2]
region = auto
endpoint_url = https://account.r2.cloudflarestorage.com
`,
      );
      await writeFile(
        join(root, ".config", "rclone", "rclone.conf"),
        `
[archive]
type = s3
provider = Cloudflare
endpoint = https://custom.example.test
region = auto
`,
      );

      const discovery = await discoverImportCandidates();

      expect(discovery.candidates).toEqual([
        expect.objectContaining({
          id: "aws:r2",
          provider: "cloudflare-r2",
          endpoint: "https://account.r2.cloudflarestorage.com",
        }),
        expect.objectContaining({
          id: "rclone:archive",
          provider: "cloudflare-r2",
          endpoint: "https://custom.example.test",
        }),
      ]);
    } finally {
      process.env.HOME = previousHome;
      await rm(root, { recursive: true, force: true });
    }
  });

  it("normalizes padded import section names and skips blank sections", async () => {
    const previousHome = process.env.HOME;
    const root = await mkdtemp(join(tmpdir(), "bucky-imports-padded-sections-"));
    process.env.HOME = root;
    try {
      await mkdir(join(root, ".aws"), { recursive: true });
      await mkdir(join(root, ".config", "rclone"), { recursive: true });
      await writeFile(
        join(root, ".aws", "config"),
        `
[profile   padded   ]
region = eu-west-1

[   ]
endpoint_url = http://127.0.0.1:9000
aws_secret_access_key = ignored-secret
`,
      );
      await writeFile(
        join(root, ".aws", "credentials"),
        `
[  padded  ]
aws_access_key_id = PADDED_ACCESS
aws_secret_access_key = padded-secret
`,
      );
      await writeFile(
        join(root, ".config", "rclone", "rclone.conf"),
        `
[  remote  ]
type = s3
provider = Custom
endpoint = https://objects.example.test

[   ]
type = s3
access_key_id = BLANK_ACCESS
secret_access_key = blank-secret
`,
      );

      const discovery = await discoverImportCandidates();
      const material = await loadImportMaterialFromDiscovery(discovery, "aws:padded");

      expect(discovery.candidates.map((candidate) => candidate.id)).toEqual([
        "aws:padded",
        "rclone:remote",
      ]);
      expect(discovery.candidates).toEqual([
        expect.objectContaining({
          displayName: "AWS padded",
          profileName: "padded",
          region: "eu-west-1",
        }),
        expect.objectContaining({
          displayName: "Custom remote",
          profileName: "remote",
          endpoint: "https://objects.example.test",
        }),
      ]);
      expect(discovery.candidates[0]?.endpoint).toBeUndefined();
      expect(discovery.candidates[1]?.hasSecret).toBe(false);
      expect(discovery.candidates[1]?.maskedAccessKeyId).toBeUndefined();
      expect(material?.secret).toEqual({
        accessKeyId: "PADDED_ACCESS",
        secretAccessKey: "padded-secret",
        sessionToken: undefined,
      });
    } finally {
      process.env.HOME = previousHome;
      await rm(root, { recursive: true, force: true });
    }
  });
});
