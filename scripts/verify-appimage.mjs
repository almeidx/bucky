#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { builtinModules } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { extractAll, listPackage } from "@electron/asar";

const nodeBuiltinDependencies = new Set(
  builtinModules.map((name) => (name.startsWith("node:") ? name.slice(5) : name)),
);

export const requiredAsarEntries = [
  "/dist/main/index.js",
  "/dist/preload/index.cjs",
  "/dist/renderer/index.html",
  "/node_modules/@aws/lambda-invoke-store/dist-cjs/invoke-store.js",
  "/node_modules/keytar/build/Release/keytar.node",
  "/package.json",
  "/LICENSE",
];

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

export function resolvePackagedPaths(root, packageMetadata, options = {}) {
  const packageName = nonEmptyString(packageMetadata?.name);
  const productName = nonEmptyString(packageMetadata?.build?.productName) ?? packageName;
  const version = nonEmptyString(packageMetadata?.version);
  if (!productName) {
    throw new Error("package.json must define a package name or build.productName.");
  }
  if (!version) {
    throw new Error("package.json must define a version.");
  }
  const artifactNamePattern = nonEmptyString(packageMetadata?.build?.artifactName);
  const artifactName = artifactNamePattern
    ? renderArtifactName(artifactNamePattern, {
        arch: resolveArtifactArch(packageMetadata, options),
        ext: "AppImage",
        name: packageName ?? productName,
        productName,
        version,
      })
    : `${productName}-${version}.AppImage`;
  return {
    appImagePath: resolve(root, "release", artifactName),
    asarPath: resolve(root, "release/linux-unpacked/resources/app.asar"),
    licensePath: resolve(root, "LICENSE"),
  };
}

function renderArtifactName(pattern, values) {
  return pattern.replaceAll(/\$\{(arch|ext|name|productName|version)\}/g, (_, macro) => {
    return values[macro];
  });
}

function resolveArtifactArch(packageMetadata, options) {
  return renderAppImageArtifactArch(
    nonEmptyString(options?.arch) ??
      configuredAppImageArch(packageMetadata) ??
      nonEmptyString(process.env.npm_config_arch) ??
      process.arch,
  );
}

function renderAppImageArtifactArch(arch) {
  return arch === "x64" ? "x86_64" : arch;
}

function configuredAppImageArch(packageMetadata) {
  const targets = packageMetadata?.build?.linux?.target;
  const normalizedTargets = Array.isArray(targets) ? targets : [targets];
  for (const target of normalizedTargets) {
    if (!target || typeof target !== "object") {
      continue;
    }
    if (nonEmptyString(target.target) !== "AppImage") {
      continue;
    }
    const arches = Array.isArray(target.arch) ? target.arch : [target.arch];
    for (const arch of arches) {
      const normalizedArch = nonEmptyString(arch);
      if (normalizedArch) {
        return normalizedArch;
      }
    }
  }
  return undefined;
}

export function requireRendererSecurityPolicy(html, label, failures) {
  const csp = rendererSecurityPolicy(html);
  if (!csp) {
    failures.push(`${label} is missing a Content-Security-Policy meta tag`);
    return;
  }
  const requiredDirectives = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "child-src 'none'",
    "worker-src 'none'",
    "media-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "manifest-src 'self'",
  ];
  for (const directive of requiredDirectives) {
    if (!csp.includes(directive)) {
      failures.push(`${label} CSP is missing directive: ${directive}`);
    }
  }
  const scriptDirective = directiveValue(csp, "script-src");
  if (scriptDirective?.includes("'unsafe-inline'") || scriptDirective?.includes("'unsafe-eval'")) {
    failures.push(`${label} CSP allows unsafe script execution`);
  }
  const connectDirective = directiveValue(csp, "connect-src");
  if (connectDirective && allowsDevServerConnection(connectDirective)) {
    failures.push(`${label} CSP allows local dev-server connections`);
  }
}

function rendererSecurityPolicy(html) {
  const meta = html.match(
    /<meta\b(?=[^>]*http-equiv=["']Content-Security-Policy["'])[^>]*>/iu,
  )?.[0];
  if (!meta) {
    return undefined;
  }
  return meta.match(/\bcontent=(["'])(.*?)\1/iu)?.[2];
}

function directiveValue(csp, directiveName) {
  return csp
    .split(";")
    .map((directive) => directive.trim())
    .find((directive) => directive.startsWith(`${directiveName} `));
}

function allowsDevServerConnection(directive) {
  return /\b(?:https?|wss?):\/\/(?:127\.0\.0\.1|0\.0\.0\.0|localhost|\[::1\])(?::\d+)?(?=$|[\s;])/iu.test(
    directive,
  );
}

export async function requirePackagedDependencyGraph(appDir, failures) {
  const manifests = [
    { dir: appDir, packageJsonPath: join(appDir, "package.json") },
    ...(await collectPackageManifests(join(appDir, "node_modules"))),
  ];

  for (const manifest of manifests) {
    const packageJson = JSON.parse(await readFile(manifest.packageJsonPath, "utf8"));
    const packageName = packageJson.name ?? manifest.dir;
    for (const dependencyName of Object.keys(packageJson.dependencies ?? {})) {
      if (!(await packageCanResolveDependency(manifest.dir, dependencyName, appDir))) {
        failures.push(`packaged app.asar dependency ${packageName} is missing ${dependencyName}`);
      }
    }
  }
}

async function collectPackageManifests(nodeModulesDir) {
  if (!(await pathExists(nodeModulesDir))) {
    return [];
  }

  const manifests = [];
  for (const entry of await readdir(nodeModulesDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) {
      continue;
    }
    const entryPath = join(nodeModulesDir, entry.name);
    if (entry.name.startsWith("@")) {
      for (const scopedEntry of await readdir(entryPath, { withFileTypes: true })) {
        if (scopedEntry.isDirectory()) {
          await collectPackageManifest(join(entryPath, scopedEntry.name), manifests);
        }
      }
      continue;
    }
    await collectPackageManifest(entryPath, manifests);
  }
  return manifests;
}

async function collectPackageManifest(packageDir, manifests) {
  const packageJsonPath = join(packageDir, "package.json");
  if (!(await pathExists(packageJsonPath))) {
    return;
  }
  manifests.push({ dir: packageDir, packageJsonPath });
  manifests.push(...(await collectPackageManifests(join(packageDir, "node_modules"))));
}

async function packageCanResolveDependency(packageDir, dependencyName, appDir) {
  if (nodeBuiltinDependencies.has(dependencyName)) {
    return true;
  }

  let currentDir = packageDir;
  while (currentDir.startsWith(appDir)) {
    if (await pathExists(join(currentDir, "node_modules", dependencyName, "package.json"))) {
      return true;
    }
    const parentDir = dirname(currentDir);
    if (parentDir === currentDir) {
      break;
    }
    currentDir = parentDir;
  }
  return false;
}

async function pathExists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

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
  } catch {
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
    if (process.argv[2] === "clean") {
      const artifacts = await cleanAppImageArtifacts();
      if (artifacts.length > 0) {
        console.log(
          `Removed ${artifacts.length} stale AppImage artifact${artifacts.length === 1 ? "" : "s"}.`,
        );
      }
    } else if (process.argv[2] === undefined) {
      const { appImagePath } = await verifyPackagedApp();
      console.log(`Verified AppImage and packaged app.asar: ${appImagePath}`);
    } else {
      throw new Error("Usage: verify-appimage.mjs [clean]");
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
/* v8 ignore stop */
