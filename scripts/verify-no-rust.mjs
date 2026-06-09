#!/usr/bin/env node
import { readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const IGNORED_DIRECTORIES = new Set([".git", "coverage", "dist", "node_modules", "release"]);
const FORBIDDEN_EXACT_NAMES = new Set(["cargo.lock", "cargo.toml"]);
const FORBIDDEN_EXTENSIONS = [".rs", ".slint"];

function isIgnoredDirectory(root, path) {
  const relativePath = relative(root, path);
  if (!relativePath) {
    return false;
  }
  return IGNORED_DIRECTORIES.has(relativePath.split(sep)[0]);
}

function isForbiddenFile(name) {
  const normalized = name.toLowerCase();
  return (
    FORBIDDEN_EXACT_NAMES.has(normalized) ||
    FORBIDDEN_EXTENSIONS.some((extension) => normalized.endsWith(extension))
  );
}

async function collectForbiddenFiles(root, directory = root, matches = []) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!isIgnoredDirectory(root, path)) {
        await collectForbiddenFiles(root, path, matches);
      }
      continue;
    }
    if (entry.isFile() && isForbiddenFile(entry.name)) {
      matches.push(relative(root, path));
    }
  }
  return matches;
}

export async function verifyNoRust(root = process.cwd()) {
  const matches = await collectForbiddenFiles(root);
  if (matches.length > 0) {
    throw new Error(`Rust/Slint artifacts are not allowed:\n${matches.sort().join("\n")}`);
  }
  return matches;
}

/* v8 ignore start */
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    await verifyNoRust();
    console.log("Verified no Rust/Slint source artifacts.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
/* v8 ignore stop */
