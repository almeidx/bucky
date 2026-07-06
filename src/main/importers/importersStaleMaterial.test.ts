import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ImportCandidate } from "../../shared/types.js";
import { loadImportMaterialFromDiscovery } from "./importers.js";

describe("stale import material loading", () => {
  it("returns stale AWS candidates without secret material when source files disappear", async () => {
    const previousHome = process.env.HOME;
    const root = await mkdtemp(join(tmpdir(), "bucky-imports-stale-"));
    process.env.HOME = root;
    try {
      const candidate = makeCandidate("aws:stale", "aws");

      await expect(
        loadImportMaterialFromDiscovery(
          {
            awsReadable: true,
            rcloneReadable: false,
            candidates: [candidate],
          },
          candidate.id,
        ),
      ).resolves.toEqual({ candidate });
    } finally {
      process.env.HOME = previousHome;
      await rm(root, { recursive: true, force: true });
    }
  });

  it("returns stale AWS candidates without secret material when source sections are missing", async () => {
    const previousHome = process.env.HOME;
    const root = await mkdtemp(join(tmpdir(), "bucky-imports-stale-"));
    process.env.HOME = root;
    try {
      await mkdir(join(root, ".aws"), { recursive: true });
      await writeFile(
        join(root, ".aws", "config"),
        `
[profile other]
aws_access_key_id = OTHER_ACCESS
aws_secret_access_key = other-secret
`,
      );
      const candidate = makeCandidate("aws:stale", "aws");

      await expect(
        loadImportMaterialFromDiscovery(
          {
            awsReadable: true,
            rcloneReadable: false,
            candidates: [candidate],
          },
          candidate.id,
        ),
      ).resolves.toEqual({ candidate });
    } finally {
      process.env.HOME = previousHome;
      await rm(root, { recursive: true, force: true });
    }
  });

  it("returns stale rclone candidates without secret material when source files disappear", async () => {
    const previousHome = process.env.HOME;
    const root = await mkdtemp(join(tmpdir(), "bucky-imports-stale-"));
    process.env.HOME = root;
    try {
      const candidate = makeCandidate("rclone:stale", "rclone");

      await expect(
        loadImportMaterialFromDiscovery(
          {
            awsReadable: false,
            rcloneReadable: true,
            candidates: [candidate],
          },
          candidate.id,
        ),
      ).resolves.toEqual({ candidate });
    } finally {
      process.env.HOME = previousHome;
      await rm(root, { recursive: true, force: true });
    }
  });

  it("returns stale rclone candidates without secret material when source sections are missing", async () => {
    const previousHome = process.env.HOME;
    const root = await mkdtemp(join(tmpdir(), "bucky-imports-stale-"));
    process.env.HOME = root;
    try {
      await mkdir(join(root, ".config", "rclone"), { recursive: true });
      await writeFile(
        join(root, ".config", "rclone", "rclone.conf"),
        `
[other]
type = s3
access_key_id = OTHER_ACCESS
secret_access_key = other-secret
`,
      );
      const candidate = makeCandidate("rclone:stale", "rclone");

      await expect(
        loadImportMaterialFromDiscovery(
          {
            awsReadable: false,
            rcloneReadable: true,
            candidates: [candidate],
          },
          candidate.id,
        ),
      ).resolves.toEqual({ candidate });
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
