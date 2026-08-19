import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ImportCandidate } from "../../shared/types.js";
import {
  type ImportDiscovery,
  discoverImportCandidates,
  loadImportMaterial,
  loadImportMaterialFromDiscovery,
  parseIni,
  sourceFileLabel,
} from "./importers.js";

const AWS_CONFIG = [".aws", "config"];
const AWS_CREDENTIALS = [".aws", "credentials"];
const RCLONE_CONF = [".config", "rclone", "rclone.conf"];

async function withTempHome<T>(run: (root: string) => Promise<T>): Promise<T> {
  const previousHome = process.env.HOME;
  const root = await mkdtemp(join(tmpdir(), "bucky-imports-"));
  process.env.HOME = root;
  try {
    return await run(root);
  } finally {
    restoreHome(previousHome);
    await rm(root, { recursive: true, force: true });
  }
}

async function writeSourceFile(root: string, segments: string[], contents: string): Promise<void> {
  const target = join(root, ...segments);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents);
}

function restoreHome(value: string | undefined): void {
  if (value === undefined) {
    delete process.env.HOME;
    return;
  }
  process.env.HOME = value;
}

function makeCandidate(id: string, source: ImportCandidate["source"]): ImportCandidate {
  return {
    id,
    source,
    profileName: "stale",
    displayName: "Stale import",
    hasSecret: true,
  };
}

const UNAVAILABLE_DISCOVERY: ImportDiscovery = {
  awsReadable: false,
  rcloneReadable: false,
  candidates: [],
};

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
});

describe("import discovery", () => {
  it("discovers AWS and rclone candidates from readable config files", async () => {
    await withTempHome(async (root) => {
      await writeSourceFile(
        root,
        AWS_CONFIG,
        `
[profile prod]
region = eu-west-1
endpoint_url = https://s3.example.test
s3_addressing_style = path_style
`,
      );
      await writeSourceFile(
        root,
        AWS_CREDENTIALS,
        `
[prod]
aws_access_key_id = AKIA_PROD_ACCESS
aws_secret_access_key = prod-secret
aws_session_token = prod-token
`,
      );
      await writeSourceFile(
        root,
        RCLONE_CONF,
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
      expect(sourceFileLabel(join(root, ...RCLONE_CONF))).toBe("rclone.conf");
    });
  });

  it("populates candidate providers inferred from AWS endpoints and rclone provider names", async () => {
    await withTempHome(async (root) => {
      await writeSourceFile(
        root,
        AWS_CONFIG,
        `
[profile r2]
region = auto
endpoint_url = https://account.r2.cloudflarestorage.com
`,
      );
      await writeSourceFile(
        root,
        RCLONE_CONF,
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
        expect.objectContaining({ id: "aws:r2", provider: "cloudflare-r2" }),
        expect.objectContaining({ id: "rclone:archive", provider: "cloudflare-r2" }),
      ]);
    });
  });

  it("normalizes padded import section names and skips blank sections", async () => {
    await withTempHome(async (root) => {
      await writeSourceFile(
        root,
        AWS_CONFIG,
        `
[profile   padded   ]
region = eu-west-1

[   ]
endpoint_url = http://127.0.0.1:9000
aws_secret_access_key = ignored-secret
`,
      );
      await writeSourceFile(
        root,
        AWS_CREDENTIALS,
        `
[  padded  ]
aws_access_key_id = PADDED_ACCESS
aws_secret_access_key = padded-secret
`,
      );
      await writeSourceFile(
        root,
        RCLONE_CONF,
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
    });
  });
});

describe("import source availability", () => {
  it("reports import capability unavailable when no source files are readable", async () => {
    await withTempHome(async () => {
      await expect(discoverImportCandidates()).resolves.toEqual(UNAVAILABLE_DISCOVERY);
      await expect(loadImportMaterial("aws:missing")).resolves.toBeUndefined();
    });
  });

  it("treats blank or relative home roots as unavailable", async () => {
    const previousHome = process.env.HOME;
    const previousCwd = process.cwd();
    const root = await mkdtemp(join(tmpdir(), "bucky-imports-relative-home-"));
    try {
      process.chdir(root);
      process.env.HOME = "relative-home";
      await writeSourceFile(
        join(root, "relative-home"),
        AWS_CREDENTIALS,
        `
[default]
aws_access_key_id = RELATIVE_ACCESS
aws_secret_access_key = relative-secret
`,
      );
      await writeSourceFile(
        join(root, "relative-home"),
        RCLONE_CONF,
        `
[remote]
type = s3
access_key_id = RELATIVE_RCLONE
secret_access_key = relative-rclone-secret
`,
      );

      await expect(discoverImportCandidates()).resolves.toEqual(UNAVAILABLE_DISCOVERY);

      process.env.HOME = "";
      await expect(discoverImportCandidates()).resolves.toEqual(UNAVAILABLE_DISCOVERY);
    } finally {
      process.chdir(previousCwd);
      restoreHome(previousHome);
      await rm(root, { recursive: true, force: true });
    }
  });

  it("ignores malformed import source paths while loading remaining readable files", async () => {
    await withTempHome(async (root) => {
      await mkdir(join(root, ...AWS_CONFIG), { recursive: true });
      await mkdir(join(root, ...RCLONE_CONF), { recursive: true });
      await writeSourceFile(
        root,
        AWS_CREDENTIALS,
        `
[default]
aws_access_key_id = DEFAULT_ACCESS
aws_secret_access_key = default-secret
`,
      );

      const discovery = await discoverImportCandidates();
      const material = await loadImportMaterial("aws:default");

      expect(discovery).toEqual({
        awsReadable: true,
        rcloneReadable: false,
        candidates: [
          expect.objectContaining({
            id: "aws:default",
            hasSecret: true,
            maskedAccessKeyId: "DEFA...CESS",
          }),
        ],
      });
      expect(material?.secret).toEqual({
        accessKeyId: "DEFAULT_ACCESS",
        secretAccessKey: "default-secret",
        sessionToken: undefined,
      });
    });
  });
});

describe("import material loading", () => {
  it("loads AWS secret material from config-only profiles", async () => {
    await withTempHome(async (root) => {
      await writeSourceFile(
        root,
        AWS_CONFIG,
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
    });
  });

  it("loads direct AWS material from credentials-only profiles", async () => {
    await withTempHome(async (root) => {
      await writeSourceFile(
        root,
        AWS_CREDENTIALS,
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
    });
  });

  it("discovers metadata-only import sources without secret-backed HTTP warnings", async () => {
    await withTempHome(async (root) => {
      await writeSourceFile(
        root,
        AWS_CONFIG,
        `
[profile virtual]
region = us-east-2
endpoint_url = http://127.0.0.1:9000
s3_addressing_style = virtual
`,
      );
      await writeSourceFile(
        root,
        RCLONE_CONF,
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
    });
  });

  const staleCases = [
    {
      name: "AWS source files disappear",
      candidateId: "aws:stale",
      source: "aws" as const,
      readable: { awsReadable: true, rcloneReadable: false },
      existingSource: undefined,
    },
    {
      name: "AWS source sections are missing",
      candidateId: "aws:stale",
      source: "aws" as const,
      readable: { awsReadable: true, rcloneReadable: false },
      existingSource: {
        segments: AWS_CONFIG,
        contents: `
[profile other]
aws_access_key_id = OTHER_ACCESS
aws_secret_access_key = other-secret
`,
      },
    },
    {
      name: "rclone source files disappear",
      candidateId: "rclone:stale",
      source: "rclone" as const,
      readable: { awsReadable: false, rcloneReadable: true },
      existingSource: undefined,
    },
    {
      name: "rclone source sections are missing",
      candidateId: "rclone:stale",
      source: "rclone" as const,
      readable: { awsReadable: false, rcloneReadable: true },
      existingSource: {
        segments: RCLONE_CONF,
        contents: `
[other]
type = s3
access_key_id = OTHER_ACCESS
secret_access_key = other-secret
`,
      },
    },
  ];

  it.each(staleCases)(
    "returns stale candidates without secret material when $name",
    async ({ candidateId, source, readable, existingSource }) => {
      await withTempHome(async (root) => {
        if (existingSource) {
          await writeSourceFile(root, existingSource.segments, existingSource.contents);
        }
        const candidate = makeCandidate(candidateId, source);

        await expect(
          loadImportMaterialFromDiscovery({ ...readable, candidates: [candidate] }, candidate.id),
        ).resolves.toEqual({ candidate });
      });
    },
  );
});
