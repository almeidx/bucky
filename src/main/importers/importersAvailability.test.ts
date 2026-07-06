import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ImportCandidate } from "../../shared/types.js";
import {
  discoverImportCandidates,
  loadImportMaterial,
  loadImportMaterialFromDiscovery,
} from "./importers.js";

describe("import source availability", () => {
  it("reports import capability unavailable when no source files are readable", async () => {
    const previousHome = process.env.HOME;
    const root = await mkdtemp(join(tmpdir(), "bucky-imports-empty-"));
    process.env.HOME = root;
    try {
      await expect(discoverImportCandidates()).resolves.toEqual({
        awsReadable: false,
        rcloneReadable: false,
        candidates: [],
      });
      await expect(loadImportMaterial("aws:missing")).resolves.toBeUndefined();
    } finally {
      process.env.HOME = previousHome;
      await rm(root, { recursive: true, force: true });
    }
  });

  it("treats blank or relative home roots as unavailable", async () => {
    const previousHome = process.env.HOME;
    const previousCwd = process.cwd();
    const root = await mkdtemp(join(tmpdir(), "bucky-imports-relative-home-"));
    try {
      process.chdir(root);
      process.env.HOME = "relative-home";
      await mkdir(join(root, "relative-home", ".aws"), { recursive: true });
      await mkdir(join(root, "relative-home", ".config", "rclone"), { recursive: true });
      await writeFile(
        join(root, "relative-home", ".aws", "credentials"),
        `
[default]
aws_access_key_id = RELATIVE_ACCESS
aws_secret_access_key = relative-secret
`,
      );
      await writeFile(
        join(root, "relative-home", ".config", "rclone", "rclone.conf"),
        `
[remote]
type = s3
access_key_id = RELATIVE_RCLONE
secret_access_key = relative-rclone-secret
`,
      );
      const staleCandidate = makeCandidate("aws:default", "aws");

      await expect(discoverImportCandidates()).resolves.toEqual({
        awsReadable: false,
        rcloneReadable: false,
        candidates: [],
      });
      await expect(
        loadImportMaterialFromDiscovery(
          {
            awsReadable: true,
            rcloneReadable: false,
            candidates: [staleCandidate],
          },
          staleCandidate.id,
        ),
      ).resolves.toEqual({ candidate: staleCandidate });

      process.env.HOME = "";
      await expect(discoverImportCandidates()).resolves.toEqual({
        awsReadable: false,
        rcloneReadable: false,
        candidates: [],
      });
    } finally {
      process.chdir(previousCwd);
      restoreHome(previousHome);
      await rm(root, { recursive: true, force: true });
    }
  });

  it("ignores malformed import source paths while loading remaining readable files", async () => {
    const previousHome = process.env.HOME;
    const root = await mkdtemp(join(tmpdir(), "bucky-imports-malformed-source-"));
    process.env.HOME = root;
    try {
      await mkdir(join(root, ".aws", "config"), { recursive: true });
      await mkdir(join(root, ".config", "rclone", "rclone.conf"), { recursive: true });
      await writeFile(
        join(root, ".aws", "credentials"),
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
    } finally {
      process.env.HOME = previousHome;
      await rm(root, { recursive: true, force: true });
    }
  });
});

function makeCandidate(id: string, source: ImportCandidate["source"]): ImportCandidate {
  return {
    id,
    source,
    profileName: "stale",
    displayName: "Stale import",
    hasSecret: true,
  };
}

function restoreHome(value: string | undefined): void {
  if (value === undefined) {
    delete process.env.HOME;
    return;
  }
  process.env.HOME = value;
}
