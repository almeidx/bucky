#!/usr/bin/env node
import { readdir, readFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const PNPM_V11_PATTERN = /^pnpm@11(?:\.|$)/u;
const IGNORED_DIRECTORIES = new Set([".git", "coverage", "dist", "node_modules", "release"]);
const FORBIDDEN_LOCKFILES = new Set([
  "bun.lock",
  "bun.lockb",
  "npm-shrinkwrap.json",
  "package-lock.json",
  "yarn.lock",
]);
const FORBIDDEN_SCRIPT_TOOL_PATTERN = /(?:^|[\s;&|])(?<tool>bun|bunx|npm|npx|yarn)(?=$|[\s;&|])/u;

function isIgnoredDirectory(root, path) {
  const relativePath = relative(root, path);
  if (!relativePath) {
    return false;
  }
  return IGNORED_DIRECTORIES.has(relativePath.split(sep)[0]);
}

function isObjectRecord(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function inspectPackageMetadata(packageMetadata, failures) {
  const packageManager = isObjectRecord(packageMetadata)
    ? packageMetadata.packageManager
    : undefined;
  if (typeof packageManager !== "string" || !PNPM_V11_PATTERN.test(packageManager)) {
    failures.push(
      typeof packageManager === "string"
        ? `packageManager must declare pnpm v11 (found ${packageManager})`
        : "packageManager must declare pnpm v11",
    );
  }

  const scripts = isObjectRecord(packageMetadata) ? packageMetadata.scripts : undefined;
  if (!isObjectRecord(scripts)) {
    return;
  }

  for (const [name, command] of Object.entries(scripts)) {
    if (typeof command !== "string") {
      failures.push(`scripts.${name} must be a string`);
      continue;
    }
    const forbiddenTool = command.match(FORBIDDEN_SCRIPT_TOOL_PATTERN)?.groups?.tool;
    if (forbiddenTool) {
      failures.push(`scripts.${name} uses ${forbiddenTool} instead of pnpm`);
    }
  }
}

export async function verifyPnpm(root = process.cwd()) {
  const failures = [];
  const packagePath = resolve(root, "package.json");
  const packageMetadata = JSON.parse(await readFile(packagePath, "utf8"));
  inspectPackageMetadata(packageMetadata, failures);

  if (!(await fileExists(resolve(root, "pnpm-lock.yaml")))) {
    failures.push("pnpm-lock.yaml is required");
  }

  const forbiddenLockfiles = (await collectForbiddenLockfiles(root)).sort();
  for (const lockfile of forbiddenLockfiles) {
    failures.push(`${lockfile} is blocked: non-pnpm lockfile`);
  }

  if (failures.length > 0) {
    throw new Error(failures.join("\n"));
  }
  return { forbiddenLockfiles, packageManager: packageMetadata.packageManager };
}

async function collectForbiddenLockfiles(root, directory = root, matches = []) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!isIgnoredDirectory(root, path)) {
        await collectForbiddenLockfiles(root, path, matches);
      }
      continue;
    }
    if (entry.isFile() && FORBIDDEN_LOCKFILES.has(entry.name)) {
      matches.push(relative(root, path));
    }
  }
  return matches;
}

async function fileExists(path) {
  try {
    await readFile(path);
    return true;
  } catch {
    return false;
  }
}

/* v8 ignore start */
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const { packageManager } = await verifyPnpm();
    console.log(`Verified pnpm v11 project guard (${packageManager}).`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
/* v8 ignore stop */
