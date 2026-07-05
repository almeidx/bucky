#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { extractAll, listPackage } from "@electron/asar";
import { listAppImageArtifacts } from "./clean-appimage-artifacts.mjs";
import { requireRendererSecurityPolicy } from "./verify-appimage-csp.mjs";
import { requirePackagedDependencyGraph } from "./verify-appimage-dependencies.mjs";
import { resolvePackagedPaths } from "./verify-appimage-paths.mjs";

export { requireRendererSecurityPolicy } from "./verify-appimage-csp.mjs";
export { requirePackagedDependencyGraph } from "./verify-appimage-dependencies.mjs";
export { resolvePackagedPaths } from "./verify-appimage-paths.mjs";

export const requiredAsarEntries = [
  "/dist/main/index.js",
  "/dist/preload/index.cjs",
  "/dist/renderer/index.html",
  "/node_modules/@aws/lambda-invoke-store/dist-cjs/invoke-store.js",
  "/node_modules/keytar/build/Release/keytar.node",
  "/package.json",
  "/LICENSE",
];

export function requireOnlyExpectedAppImages(appImagePaths, expectedAppImagePath, failures) {
  const expectedPath = resolve(expectedAppImagePath);
  const unexpectedPaths = [
    ...new Set(appImagePaths.map((path) => resolve(path)).filter((path) => path !== expectedPath)),
  ].sort();

  for (const path of unexpectedPaths) {
    failures.push(`release contains unexpected AppImage artifact: ${path}`);
  }
}

export function requireAsarEntries(asarList, failures) {
  for (const entry of requiredAsarEntries) {
    if (!asarList.includes(entry)) {
      failures.push(`packaged app.asar is missing ${entry}`);
    }
  }
}

function nonEmptyString(value) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function requireAppImageRuntimeMetadata(versionOutput, offsetOutput, label, failures) {
  const version = nonEmptyString(versionOutput);
  if (!version || !/^Version:\s+\S+/u.test(version)) {
    failures.push(`${label} runtime did not report an AppImageKit version`);
  }

  const offset = Number.parseInt(nonEmptyString(offsetOutput) ?? "", 10);
  if (!Number.isSafeInteger(offset) || offset <= 0) {
    failures.push(`${label} runtime did not report a valid filesystem offset`);
  }
}

/* v8 ignore start */
async function requireFile(path, label, failures) {
  try {
    const file = await stat(path);
    if (!file.isFile()) {
      failures.push(`${label} is not a file: ${path}`);
    }
    if (file.size <= 0) {
      failures.push(`${label} is empty: ${path}`);
    }
    return file;
  } catch (error) {
    failures.push(`${label} is missing: ${path}`);
    return undefined;
  }
}

function requireGplV3Text(content, label, failures) {
  const requiredMarkers = [
    "GNU GENERAL PUBLIC LICENSE\nVersion 3, 29 June 2007",
    "TERMS AND CONDITIONS",
    "END OF TERMS AND CONDITIONS",
    "How to Apply These Terms to Your New Programs",
  ];
  if (content.length < 30_000) {
    failures.push(`${label} does not contain the full GPLv3 text`);
  }
  for (const marker of requiredMarkers) {
    if (!content.includes(marker)) {
      failures.push(`${label} is missing GPLv3 marker: ${marker}`);
    }
  }
}

function appImageRuntimeCommandOutput(path, args) {
  const result = spawnSync(path, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 5_000,
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || `exited with status ${result.status}`);
  }
  return `${result.stdout}${result.stderr}`;
}

export async function verifyPackagedApp(root = process.cwd()) {
  const packagePath = resolve(root, "package.json");
  const packageMetadata = JSON.parse(await readFile(packagePath, "utf8"));
  const { appImagePath, asarPath, licensePath } = resolvePackagedPaths(root, packageMetadata);
  const failures = [];

  try {
    requireOnlyExpectedAppImages(await listAppImageArtifacts(root), appImagePath, failures);
  } catch (error) {
    failures.push(`Unable to inspect release AppImage artifacts: ${error.message}`);
  }

  const appImage = await requireFile(appImagePath, "AppImage", failures);
  await requireFile(asarPath, "packaged app.asar", failures);
  await requireFile(licensePath, "repository LICENSE", failures);

  if (appImage) {
    if ((appImage.mode & 0o111) === 0) {
      failures.push(`AppImage is not executable: ${appImagePath}`);
    }
    try {
      requireAppImageRuntimeMetadata(
        appImageRuntimeCommandOutput(appImagePath, ["--appimage-version"]),
        appImageRuntimeCommandOutput(appImagePath, ["--appimage-offset"]),
        "AppImage",
        failures,
      );
    } catch (error) {
      failures.push(`Unable to execute AppImage runtime metadata checks: ${error.message}`);
    }
  }

  try {
    const license = await readFile(licensePath, "utf8");
    requireGplV3Text(license, "repository LICENSE", failures);
  } catch (error) {
    failures.push(`Unable to inspect repository LICENSE: ${error.message}`);
  }

  let asarList = "";
  try {
    asarList = listPackage(asarPath).join("\n");
  } catch (error) {
    failures.push(`Unable to inspect packaged app.asar: ${error.message}`);
  }

  requireAsarEntries(asarList, failures);

  if (asarList.includes("/node_modules/usocket")) {
    failures.push("packaged app.asar includes the unused optional usocket module");
  }

  try {
    const extractedAsarDir = await mkdtemp(join(tmpdir(), "bucky-asar-"));
    try {
      extractAll(asarPath, extractedAsarDir);
      const packagedLicense = await readFile(join(extractedAsarDir, "LICENSE"), "utf8");
      requireGplV3Text(packagedLicense, "packaged LICENSE", failures);
      const rendererHtml = await readFile(
        join(extractedAsarDir, "dist/renderer/index.html"),
        "utf8",
      );
      requireRendererSecurityPolicy(rendererHtml, "packaged renderer index.html", failures);
      await requirePackagedDependencyGraph(extractedAsarDir, failures);
    } finally {
      await rm(extractedAsarDir, { force: true, recursive: true });
    }
  } catch (error) {
    failures.push(`Unable to inspect packaged app.asar contents: ${error.message}`);
  }

  if (failures.length > 0) {
    throw new Error(failures.join("\n"));
  }

  return { appImagePath, asarPath, licensePath };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const { appImagePath } = await verifyPackagedApp();
    console.log(`Verified AppImage and packaged app.asar: ${appImagePath}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
/* v8 ignore stop */
