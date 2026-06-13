#!/usr/bin/env node
import { readdir, readFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const IGNORED_DIRECTORIES = new Set([".git", "coverage", "dist", "node_modules", "release"]);
const DEPENDENCY_GROUPS = ["dependencies", "devDependencies", "optionalDependencies"];
const WORKFLOW_DIRECTORY = ".github/workflows";
const WORKFLOW_FILE_PATTERN = /\.ya?ml$/u;
const FORBIDDEN_EXACT_NAMES = new Set([
  "cargo.lock",
  "cargo.toml",
  "clippy.toml",
  "rust-toolchain",
  "rust-toolchain.toml",
  "rustfmt.toml",
]);
const FORBIDDEN_RELATIVE_PATHS = new Set([".cargo/config", ".cargo/config.toml"]);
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
  /(?:^|[\s;&|])(?<tool>cargo(?:-clippy)?|clippy(?:-driver)?|rustc|rustup|tauri|wasm-pack|neon|napi|slint-(?:compiler|viewer|lsp))(?=$|[\s;&|])/u;

function isIgnoredDirectory(root, path) {
  const relativePath = relative(root, path);
  if (!relativePath) {
    return false;
  }
  return IGNORED_DIRECTORIES.has(relativePath.split(sep)[0]);
}

function normalizedRelativePath(root, path) {
  return relative(root, path).split(sep).join("/").toLowerCase();
}

function isForbiddenFile(root, path, name) {
  const normalized = name.toLowerCase();
  return (
    FORBIDDEN_EXACT_NAMES.has(normalized) ||
    FORBIDDEN_EXTENSIONS.some((extension) => normalized.endsWith(extension)) ||
    FORBIDDEN_RELATIVE_PATHS.has(normalizedRelativePath(root, path))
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

export function inspectWorkflowSource(path, content, failures) {
  for (const [index, rawLine] of content.split(/\r?\n/u).entries()) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const blockedTool = line.match(BLOCKED_SCRIPT_TOOL_PATTERN)?.groups?.tool;
    if (blockedTool) {
      failures.push(
        `${path}:${index + 1} uses ${blockedTool}: Rust/Slint build tooling is blocked`,
      );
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
    if (entry.isFile() && isForbiddenFile(root, path, entry.name)) {
      matches.push(relative(root, path));
    }
  }
  return matches;
}

async function collectWorkflowSources(
  root,
  directory = resolve(root, WORKFLOW_DIRECTORY),
  sources = [],
) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return sources;
    }
    throw error;
  }
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await collectWorkflowSources(root, path, sources);
      continue;
    }
    if (entry.isFile() && WORKFLOW_FILE_PATTERN.test(entry.name)) {
      sources.push({ path: relative(root, path), content: await readFile(path, "utf8") });
    }
  }
  return sources;
}

export async function verifyNoRust(root = process.cwd()) {
  const failures = [];
  const packagePath = resolve(root, "package.json");
  const packageMetadata = JSON.parse(await readFile(packagePath, "utf8"));
  inspectPackageMetadata(packageMetadata, failures);
  for (const workflow of await collectWorkflowSources(root)) {
    inspectWorkflowSource(workflow.path, workflow.content, failures);
  }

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
    console.log("Verified no Rust/Slint source, workflow, or package artifacts.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
/* v8 ignore stop */
