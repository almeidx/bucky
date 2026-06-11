#!/usr/bin/env node
import { readdir, readFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const PNPM_V11_PATTERN = /^pnpm@11(?:\.|$)/u;
const PNPM_ACTION_VERSION_PATTERN = /^11(?:\.|$)/u;
const PNPM_WORKFLOW_COMMAND_PATTERN = /(?:^|[\s;&|])pnpm(?:$|[\s;&|])/u;
const IGNORED_DIRECTORIES = new Set([".git", "coverage", "dist", "node_modules", "release"]);
const WORKFLOW_DIRECTORY = ".github/workflows";
const WORKFLOW_FILE_PATTERN = /\.ya?ml$/u;
const FORBIDDEN_LOCKFILES = new Set([
  "bun.lock",
  "bun.lockb",
  "npm-shrinkwrap.json",
  "package-lock.json",
  "yarn.lock",
]);
const FORBIDDEN_SCRIPT_TOOL_PATTERN = /(?:^|[\s;&|])(?<tool>bun|bunx|npm|npx|yarn)(?=$|[\s;&|])/u;
const FORBIDDEN_WORKFLOW_TOOL_PATTERN = /(?:^|[\s;&|])(?<tool>bun|bunx|npm|npx|yarn)(?=$|[\s;&|])/u;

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

export function inspectWorkflowSource(path, content, failures) {
  const lines = content.split(/\r?\n/u);
  let foundPnpmAction = false;
  let foundPnpmCommand = false;
  let runBlockIndent = null;

  for (const [index, line] of lines.entries()) {
    const lineNumber = index + 1;
    const trimmed = line.trim();

    if (runBlockIndent !== null) {
      const indent = countLeadingSpaces(line);
      if (trimmed === "" || indent > runBlockIndent) {
        if (trimmed !== "" && !trimmed.startsWith("#")) {
          foundPnpmCommand ||= PNPM_WORKFLOW_COMMAND_PATTERN.test(trimmed);
          inspectWorkflowRunCommand(path, lineNumber, trimmed, failures);
        }
        continue;
      }
      runBlockIndent = null;
    }

    const pnpmActionMatch = line.match(/uses:\s*pnpm\/action-setup@(?<version>[^\s#]+)/u);
    if (pnpmActionMatch) {
      foundPnpmAction = true;
      const actionVersion = pnpmActionMatch.groups?.version ?? "";
      if (actionVersion !== "v4") {
        failures.push(
          `${path}:${lineNumber} uses pnpm/action-setup@${actionVersion}; expected @v4`,
        );
      }
      const pinnedVersion = findWorkflowActionInput(lines, index, "version");
      if (typeof pinnedVersion !== "string" || !PNPM_ACTION_VERSION_PATTERN.test(pinnedVersion)) {
        failures.push(`${path}:${lineNumber} must pin pnpm/action-setup to pnpm v11`);
      }
      continue;
    }

    const cacheMatch = line.match(/^\s*cache:\s*["']?(?<cache>bun|npm|yarn)["']?(?:\s|#|$)/u);
    if (cacheMatch) {
      failures.push(`${path}:${lineNumber} uses ${cacheMatch.groups?.cache} cache instead of pnpm`);
      continue;
    }

    const runMatch = line.match(/^(?<indent>\s*)(?:-\s*)?run:\s*(?<command>.*)$/u);
    if (!runMatch) {
      continue;
    }

    const command = runMatch.groups?.command.trim() ?? "";
    if (command.startsWith("|") || command.startsWith(">")) {
      runBlockIndent = runMatch.groups?.indent.length ?? 0;
      continue;
    }

    foundPnpmCommand ||= PNPM_WORKFLOW_COMMAND_PATTERN.test(command);
    inspectWorkflowRunCommand(path, lineNumber, command, failures);
  }

  if (foundPnpmCommand && !foundPnpmAction) {
    failures.push(`${path} uses pnpm commands without pnpm/action-setup@v4`);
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

  for (const workflowPath of await collectWorkflowFiles(root)) {
    inspectWorkflowSource(
      relative(root, workflowPath),
      await readFile(workflowPath, "utf8"),
      failures,
    );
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

async function collectWorkflowFiles(root) {
  const directory = resolve(root, WORKFLOW_DIRECTORY);
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  }

  return entries
    .filter((entry) => entry.isFile() && WORKFLOW_FILE_PATTERN.test(entry.name))
    .map((entry) => join(directory, entry.name))
    .sort();
}

function countLeadingSpaces(value) {
  return value.length - value.trimStart().length;
}

function findWorkflowActionInput(lines, actionLineIndex, inputName) {
  const actionIndent = countLeadingSpaces(lines[actionLineIndex] ?? "");
  const inputPattern = new RegExp(`^\\s*${inputName}:\\s*["']?(?<value>[^"'\\s#]+)["']?`, "u");

  for (let index = actionLineIndex + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) {
      continue;
    }
    if (countLeadingSpaces(line) <= actionIndent) {
      break;
    }
    const inputMatch = line.match(inputPattern);
    if (inputMatch) {
      return inputMatch.groups?.value;
    }
  }
  return undefined;
}

function inspectWorkflowRunCommand(path, lineNumber, command, failures) {
  const shellCommand = command.replace(/\s+#.*$/u, "");
  const forbiddenTool = shellCommand.match(FORBIDDEN_WORKFLOW_TOOL_PATTERN)?.groups?.tool;
  if (forbiddenTool) {
    failures.push(`${path}:${lineNumber} uses ${forbiddenTool} instead of pnpm`);
  }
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
