#!/usr/bin/env node
import { readdir, readFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const IGNORED_DIRECTORIES = new Set([".git", "coverage", "dist", "node_modules", "release"]);
const DEPENDENCY_GROUPS = ["dependencies", "devDependencies", "optionalDependencies"];
const FORBIDDEN_EXACT_NAMES = new Set(["cargo.lock", "cargo.toml"]);
const FORBIDDEN_EXTENSIONS = [".rs", ".slint"];
const BLOCKED_DEPENDENCIES = [
  { pattern: /^@slint-ui\//u, reason: "Slint runtime/tooling dependency" },
  { pattern: /^slint-ui$/u, reason: "Slint runtime/tooling dependency" },
  { pattern: /^@tauri-apps\//u, reason: "Tauri/Rust desktop dependency" },
  { pattern: /^tauri$/u, reason: "Tauri/Rust desktop dependency" },
  { pattern: /^@napi-rs\/cli$/u, reason: "Rust native-addon build tooling" },
  { pattern: /^napi-rs$/u, reason: "Rust native-addon build tooling" },
  { pattern: /^neon-cli$/u, reason: "Rust native-addon build tooling" },
  { pattern: /^wasm-pack$/u, reason: "Rust/Wasm build tooling" },
];
const BLOCKED_SCRIPT_TOOL_PATTERN =
  /(?:^|[\s;&|])(?<tool>cargo|rustc|rustup|tauri|wasm-pack|neon|napi|slint-(?:compiler|viewer|lsp))(?=$|[\s;&|])/u;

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

function isObjectRecord(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function inspectPackageMetadata(packageMetadata, failures) {
  for (const group of DEPENDENCY_GROUPS) {
    const dependencies = isObjectRecord(packageMetadata) ? packageMetadata[group] : undefined;
    if (!isObjectRecord(dependencies)) {
      continue;
    }
    for (const dependencyName of Object.keys(dependencies)) {
      const blocked = BLOCKED_DEPENDENCIES.find(({ pattern }) => pattern.test(dependencyName));
      if (blocked) {
        failures.push(`${group}.${dependencyName} is blocked: ${blocked.reason}`);
      }
    }
  }

  const scripts = isObjectRecord(packageMetadata) ? packageMetadata.scripts : undefined;
  if (!isObjectRecord(scripts)) {
    return;
  }
  for (const [name, command] of Object.entries(scripts)) {
    if (typeof command !== "string") {
      continue;
    }
    const blockedTool = command.match(BLOCKED_SCRIPT_TOOL_PATTERN)?.groups?.tool;
    if (blockedTool) {
      failures.push(`scripts.${name} uses ${blockedTool}: Rust/Slint build tooling is blocked`);
    }
  }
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
  const failures = [];
  const packagePath = resolve(root, "package.json");
  const packageMetadata = JSON.parse(await readFile(packagePath, "utf8"));
  inspectPackageMetadata(packageMetadata, failures);

  const matches = await collectForbiddenFiles(root);
  if (matches.length > 0) {
    failures.push(`Rust/Slint artifacts are not allowed:\n${matches.sort().join("\n")}`);
  }
  if (failures.length > 0) {
    throw new Error(failures.join("\n"));
  }
  return matches;
}

/* v8 ignore start */
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    await verifyNoRust();
    console.log("Verified no Rust/Slint source or package artifacts.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
/* v8 ignore stop */
