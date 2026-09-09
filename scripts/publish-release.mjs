#!/usr/bin/env node
import { execFile } from "node:child_process";
import { readdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { normalizeReleaseVersion } from "./release-version.mjs";

const execFileAsync = promisify(execFile);

async function runCommand(command, args, options) {
  const { stdout } = await execFileAsync(command, args, {
    ...options,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  return stdout;
}

export async function publishRelease({
  root = process.cwd(),
  tag,
  commit,
  prerelease,
  run = runCommand,
}) {
  const version = normalizeReleaseVersion(tag);
  if (tag !== `v${version}` || prerelease !== version.includes("-")) {
    throw new Error("Release tag and prerelease flag must match the release version.");
  }
  if (typeof commit !== "string" || !/^[a-f0-9]{40}$/u.test(commit)) {
    throw new Error("The intended release commit must be a full commit SHA.");
  }

  const git = async (...args) => (await run("git", args, { cwd: root })).trim();
  const gh = (...args) => run("gh", args, { cwd: root });
  if ((await git("rev-parse", "--verify", "HEAD^{commit}")) !== commit) {
    throw new Error(`Checkout does not match intended release commit ${commit}.`);
  }

  const tagRef = `refs/tags/${tag}`;
  const localTag = await git("tag", "--list", tag);
  if (localTag && (await git("rev-parse", "--verify", `${tagRef}^{commit}`)) !== commit) {
    throw new Error(`Local tag ${tag} does not match intended release commit ${commit}.`);
  }
  // Inspect origin even when checkout already fetched tags: never trust a stale local ref.
  const readRemoteCommit = async () => {
    const remoteRefs = new Map(
      (await git("ls-remote", "--tags", "origin", tagRef, `${tagRef}^{}`))
        .split("\n")
        .filter(Boolean)
        .map((line) => {
          const [sha, ref] = line.split(/\s+/u);
          return [ref, sha];
        }),
    );
    const remoteCommit = remoteRefs.get(`${tagRef}^{}`) ?? remoteRefs.get(tagRef);
    if (remoteCommit && remoteCommit !== commit) {
      throw new Error(`Remote tag ${tag} does not match intended release commit ${commit}.`);
    }
    return remoteCommit;
  };
  const remoteCommit = await readRemoteCommit();

  // The releases-by-tag endpoint does not find drafts. Listing all authenticated
  // pages also avoids treating an API/authentication failure as an absent release.
  const pages = JSON.parse(
    await gh("api", "--paginate", "--slurp", "repos/{owner}/{repo}/releases?per_page=100"),
  );
  if (!Array.isArray(pages) || !pages.every(Array.isArray)) {
    throw new Error("Invalid release listing response.");
  }
  const matches = pages.flat().filter((release) => release?.tag_name === tag);
  if (matches.length > 1) {
    throw new Error(`Multiple releases match ${tag}; refusing to select one.`);
  }
  const existingRelease = matches[0];
  if (existingRelease && typeof existingRelease.draft !== "boolean") {
    throw new Error(`Invalid release state for ${tag}.`);
  }
  if (existingRelease?.draft === false) {
    if (!remoteCommit) {
      throw new Error(`Published release ${tag} has no remote tag; refusing to recreate it.`);
    }
    console.log(`Release ${tag} is already published at ${commit}; nothing to do.`);
    return "already-published";
  }

  const releaseDir = resolve(root, "release");
  const appImages = (await readdir(releaseDir, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith(".AppImage"))
    .map((entry) => resolve(releaseDir, entry.name))
    .sort();
  if (appImages.length === 0) {
    throw new Error("No release/*.AppImage artifacts found.");
  }
  const assets = [...appImages, resolve(releaseDir, "SHA256SUMS")];
  const notesPath = resolve(root, "release_notes.txt");
  for (const path of [...assets, notesPath]) {
    const metadata = await stat(path);
    if (!metadata.isFile() || metadata.size === 0) {
      throw new Error(`Release file is empty or not a regular file: ${path}`);
    }
  }

  if (!remoteCommit) {
    if (!localTag) {
      await git("tag", "-a", tag, commit, "-m", `Release ${tag}`);
    }
    // An ordinary, fully qualified push refuses to replace a tag created concurrently.
    await git("push", "origin", `${tagRef}:${tagRef}`);
  }

  const metadataArgs = [
    "--title",
    `Bucky ${tag}`,
    "--notes-file",
    notesPath,
    `--prerelease=${prerelease}`,
  ];
  if ((await readRemoteCommit()) !== commit) {
    throw new Error(`Remote tag ${tag} disappeared before release mutation.`);
  }
  if (existingRelease) {
    console.log(`Resuming draft release ${tag}.`);
    await gh("release", "edit", tag, ...metadataArgs);
  } else {
    await gh("release", "create", tag, "--draft", "--verify-tag", ...metadataArgs);
  }
  // Replacement is safe while the release is a draft. A failed upload leaves
  // that draft resumable; immutable releases receive every asset before publish.
  await gh("release", "upload", tag, "--clobber", ...assets);
  if ((await readRemoteCommit()) !== commit) {
    throw new Error(`Remote tag ${tag} disappeared before publication.`);
  }
  // gh edit only applies --verify-tag when --tag is explicitly supplied.
  await gh("release", "edit", tag, "--tag", tag, "--draft=false", "--verify-tag");
  console.log(`Published release ${tag} at ${commit}.`);
  return "published";
}

/* v8 ignore start */
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    await publishRelease({
      tag: process.env.TAG,
      commit: process.env.RELEASE_COMMIT,
      prerelease:
        process.env.PRERELEASE === "true"
          ? true
          : process.env.PRERELEASE === "false"
            ? false
            : undefined,
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
/* v8 ignore stop */
