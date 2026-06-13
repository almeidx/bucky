#!/usr/bin/env node
import { readdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

export async function listAppImageArtifacts(root = process.cwd()) {
  const releaseDir = resolve(root, "release");
  let entries = [];
  try {
    entries = await readdir(releaseDir, { withFileTypes: true });
  } catch (error) {
    if (error?.code === "ENOENT") {
      return [];
    }
    throw error;
  }
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".AppImage"))
    .map((entry) => join(releaseDir, entry.name))
    .sort();
}

export async function cleanAppImageArtifacts(root = process.cwd()) {
  const artifacts = await listAppImageArtifacts(root);
  await Promise.all(artifacts.map((artifact) => rm(artifact, { force: true })));
  return artifacts;
}

/* v8 ignore start */
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const artifacts = await cleanAppImageArtifacts();
  if (artifacts.length > 0) {
    console.log(
      `Removed ${artifacts.length} stale AppImage artifact${artifacts.length === 1 ? "" : "s"}.`,
    );
  }
}
/* v8 ignore stop */
