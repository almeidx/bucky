#!/usr/bin/env node
import { readdir, readFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const IGNORED_DIRECTORIES = new Set([".git", "coverage", "dist", "node_modules", "release"]);
const TEXT_FILE_EXTENSIONS = new Set([
  "",
  ".css",
  ".html",
  ".js",
  ".json",
  ".jsx",
  ".md",
  ".mjs",
  ".sh",
  ".svg",
  ".toml",
  ".ts",
  ".tsx",
  ".txt",
  ".yaml",
  ".yml",
]);
const FORBIDDEN_FIXTURE_TOKEN = Buffer.from("dG9taQ==", "base64").toString("utf8");
const FORBIDDEN_FIXTURE_PATTERN = new RegExp(
  `(^|[^A-Za-z0-9_])${escapeRegExp(FORBIDDEN_FIXTURE_TOKEN)}(?=$|[^A-Za-z0-9_])`,
  "iu",
);

export function isIgnoredDirectory(root, path) {
  const relativePath = relative(root, path);
  if (!relativePath) {
    return false;
  }
  return IGNORED_DIRECTORIES.has(relativePath.split(sep)[0]);
}

function extensionFor(name) {
  const lastDot = name.lastIndexOf(".");
  return lastDot <= 0 ? "" : name.slice(lastDot).toLowerCase();
}

function isTextFile(name) {
  return TEXT_FILE_EXTENSIONS.has(extensionFor(name));
}

export function inspectNamingSource(path, content, failures) {
  const lines = content.split(/\r?\n/u);
  for (const [index, line] of lines.entries()) {
    if (FORBIDDEN_FIXTURE_PATTERN.test(line)) {
      failures.push(`${path}:${index + 1} uses a forbidden fixture name; use generic names`);
    }
  }
}

export async function verifyNaming(root = process.cwd()) {
  const failures = [];
  const files = await collectTextFiles(root);
  for (const file of files) {
    inspectNamingSource(relative(root, file), await readFile(file, "utf8"), failures);
  }
  if (failures.length > 0) {
    throw new Error(failures.join("\n"));
  }
  return files.map((file) => relative(root, file)).sort();
}

async function collectTextFiles(root, directory = root, matches = []) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!isIgnoredDirectory(root, path)) {
        await collectTextFiles(root, path, matches);
      }
      continue;
    }
    if (entry.isFile() && isTextFile(entry.name)) {
      matches.push(path);
    }
  }
  return matches;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

/* v8 ignore start */
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const files = await verifyNaming();
    console.log(`Verified generic fixture naming in ${files.length} text files.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
/* v8 ignore stop */
