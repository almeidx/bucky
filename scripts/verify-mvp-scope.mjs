#!/usr/bin/env node
import { readdir, readFile } from "node:fs/promises";
import { extname, join, relative, resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const SOURCE_DIRS = ["src/shared", "src/main", "src/preload", "src/renderer/src"];
const SOURCE_EXTENSIONS = new Set([".cjs", ".js", ".jsx", ".mjs", ".ts", ".tsx"]);
const DEPENDENCY_GROUPS = ["dependencies", "devDependencies", "optionalDependencies"];
const BLOCKED_DEPENDENCIES = [
  { pattern: /^@aws-sdk\/lib-storage$/u, reason: "direct object upload helper SDK" },
  { pattern: /^uppy$/u, reason: "browser upload UI/runtime" },
  { pattern: /^@uppy\//u, reason: "browser upload UI/runtime" },
  { pattern: /^dropzone$/u, reason: "browser upload UI/runtime" },
];
const BLOCKED_SOURCE_PATTERNS = [
  {
    pattern: /\bPutObjectCommand\b/u,
    reason: "direct object upload command",
  },
  {
    pattern: /\bOperationKind\b[\s\S]*?\bupload\b/u,
    reason: "upload operation kind",
  },
  {
    pattern: /\bstartUpload\b/u,
    reason: "upload start API",
  },
  {
    pattern: /\b(?:UploadRequest|UploadResult)\b/u,
    reason: "upload request/result model",
  },
  {
    pattern: /["'](?:object:upload|upload:[^"']*)["']/u,
    reason: "upload IPC channel",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\bUpload\s+(?:file|files|folder|folders|object|objects|prefix|prefixes)\b|\b(?:Choose|Select)\s+[^"'`]*\s+to upload\b|\bDrop files\b)[^"'`]*["'`]|aria-label=["'][^"']*\bUpload\b[^"']*["']|>\s*Upload(?:\s+(?:file|files|folder|folders|object|objects|prefix|prefixes))?\s*<)/iu,
    reason: "user-facing upload UI",
  },
  {
    pattern: /\b(?:CreateFolderMarker|FolderMarkerRequest|createFolderMarker|startFolderMarker)\b/u,
    reason: "folder marker creation API",
  },
  {
    pattern: /["'](?:folder:create|folder-marker:create|prefix:create)["']/u,
    reason: "folder marker creation IPC channel",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\b(?:Create|New)\s+(?:folder|prefix)\b|\bCreate\s+folder marker\b)[^"'`]*["'`]|aria-label=["'][^"']*\b(?:Create|New)\s+(?:folder|prefix)\b[^"']*["']|>\s*(?:Create|New)\s+(?:folder|prefix)\s*<)/iu,
    reason: "folder marker creation UI",
  },
];

export function inspectPackageMetadata(packageMetadata, failures) {
  for (const group of DEPENDENCY_GROUPS) {
    const dependencies = packageMetadata?.[group];
    if (!dependencies || typeof dependencies !== "object" || Array.isArray(dependencies)) {
      continue;
    }
    for (const dependencyName of Object.keys(dependencies)) {
      const blocked = BLOCKED_DEPENDENCIES.find(({ pattern }) => pattern.test(dependencyName));
      if (blocked) {
        failures.push(`${group}.${dependencyName} is blocked: ${blocked.reason}`);
      }
    }
  }
}

export function inspectProductionSource(path, content, failures) {
  for (const blocked of BLOCKED_SOURCE_PATTERNS) {
    if (blocked.pattern.test(content)) {
      failures.push(`${path} is blocked: ${blocked.reason}`);
    }
  }
}

export async function verifyMvpScope(root = process.cwd()) {
  const failures = [];
  const packagePath = resolve(root, "package.json");
  const packageMetadata = JSON.parse(await readFile(packagePath, "utf8"));
  inspectPackageMetadata(packageMetadata, failures);

  let inspectedFiles = 0;
  for (const sourceDir of SOURCE_DIRS) {
    const absoluteSourceDir = resolve(root, sourceDir);
    for (const file of await productionSourceFiles(absoluteSourceDir)) {
      inspectedFiles += 1;
      const content = await readFile(file, "utf8");
      inspectProductionSource(relative(root, file), content, failures);
    }
  }

  if (failures.length > 0) {
    throw new Error(failures.join("\n"));
  }
  return { inspectedFiles };
}

async function productionSourceFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const files = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await productionSourceFiles(path)));
      continue;
    }
    if (!entry.isFile() || !shouldInspectSourceFile(path)) {
      continue;
    }
    files.push(path);
  }
  return files;
}

function shouldInspectSourceFile(path) {
  const extension = extname(path);
  return (
    SOURCE_EXTENSIONS.has(extension) &&
    !path.endsWith(".test.ts") &&
    !path.endsWith(".test.tsx") &&
    !path.endsWith(".spec.ts") &&
    !path.endsWith(".spec.tsx")
  );
}

/* v8 ignore start */
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const { inspectedFiles } = await verifyMvpScope();
    console.log(`Verified MVP scope exclusions in ${inspectedFiles} source files.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
/* v8 ignore stop */
