#!/usr/bin/env node
import { readdir, readFile } from "node:fs/promises";
import { extname, join, relative, resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const SOURCE_DIRS = ["src/main", "src/preload", "src/renderer/src"];
const SOURCE_EXTENSIONS = new Set([".cjs", ".js", ".jsx", ".mjs", ".ts", ".tsx"]);
const DEPENDENCY_GROUPS = ["dependencies", "devDependencies", "optionalDependencies"];
const BLOCKED_DEPENDENCIES = [
  { pattern: /^@sentry\//u, reason: "Sentry crash or telemetry SDK" },
  { pattern: /^sentry$/u, reason: "Sentry crash or telemetry SDK" },
  { pattern: /^newrelic$/u, reason: "New Relic telemetry SDK" },
  { pattern: /^posthog-js$/u, reason: "PostHog telemetry SDK" },
  { pattern: /^datadog-/u, reason: "Datadog telemetry SDK" },
  { pattern: /^@datadog\//u, reason: "Datadog telemetry SDK" },
];
const BLOCKED_SOURCE_PATTERNS = [
  {
    pattern: /\bcrashReporter\s*\.\s*start\s*\(/u,
    reason: "starts Electron crashReporter",
  },
  {
    pattern: /\bcrashReporter\s*\.\s*setUploadToServer\s*\(\s*true\s*\)/u,
    reason: "enables Electron crash uploads",
  },
  {
    pattern: /\buploadToServer\s*:\s*true\b/u,
    reason: "enables crash report uploads",
  },
  {
    pattern: /\bsubmitURL\s*:/u,
    reason: "defines a crash report upload URL",
  },
  {
    pattern:
      /\b(?:sendTelemetry|recordTelemetry|trackEvent|trackPageView|captureEvent|captureException|identifyUser|logAnalyticsEvent)\s*\(/u,
    reason: "sends telemetry or analytics events",
  },
  {
    pattern: /\b(?:telemetry|analytics)\s*\.\s*(?:track|capture|identify|page|event|send)\s*\(/iu,
    reason: "sends telemetry or analytics events",
  },
  {
    pattern: /\bnavigator\s*\.\s*sendBeacon\s*\(/u,
    reason: "uses browser beacon telemetry transport",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\b(?:Enable|Send|Share|Upload)\s+(?:telemetry|usage\s+analytics|analytics|crash\s+reports?|diagnostics)\b|\bUsage\s+analytics\b|\bAnonymous\s+analytics\b|\bHelp\s+improve\s+Bucky\b)[^"'`]*["'`]|aria-label=["'][^"']*(?:\b(?:Enable|Send|Share|Upload)\s+(?:telemetry|usage\s+analytics|analytics|crash\s+reports?|diagnostics)\b|\bUsage\s+analytics\b|\bAnonymous\s+analytics\b|\bHelp\s+improve\s+Bucky\b)[^"']*["']|>\s*(?:(?:Enable|Send|Share|Upload)\s+(?:telemetry|usage\s+analytics|analytics|crash\s+reports?|diagnostics)|Usage\s+analytics|Anonymous\s+analytics|Help\s+improve\s+Bucky)\s*<)/iu,
    reason: "user-facing telemetry or crash upload UI",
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

export async function verifyNoTelemetry(root = process.cwd()) {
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
    const { inspectedFiles } = await verifyNoTelemetry();
    console.log(`Verified no telemetry or crash-upload paths in ${inspectedFiles} source files.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
/* v8 ignore stop */
