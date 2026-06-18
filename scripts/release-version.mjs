#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const constantsVersionPattern = /export const APP_VERSION = "(?<version>[^"]+)";/u;

export function normalizeReleaseVersion(input) {
  if (typeof input !== "string") {
    throw new Error("Release version must be a string.");
  }
  const version = input.trim().replace(/^v/u, "");
  if (!isValidReleaseVersion(version)) {
    throw new Error("Release version must use SemVer like 1.2.3 or 1.2.3-beta.1.");
  }
  return version;
}

function isValidReleaseVersion(version) {
  return /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:0|[1-9]\d*|[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|[A-Za-z-][0-9A-Za-z-]*))*)?$/u.test(
    version,
  );
}

export async function readReleaseMetadata(root = process.cwd()) {
  const packagePath = resolve(root, "package.json");
  const constantsPath = resolve(root, "src/shared/constants.ts");
  const packageJson = JSON.parse(await readFile(packagePath, "utf8"));
  const constants = await readFile(constantsPath, "utf8");
  const constantsMatch = constants.match(constantsVersionPattern);
  const packageVersion = packageJson.version;
  const constantsVersion = constantsMatch?.groups?.version;
  if (typeof packageVersion !== "string") {
    throw new Error("package.json must define a string version.");
  }
  if (!constantsVersion) {
    throw new Error("src/shared/constants.ts must export APP_VERSION.");
  }
  return { constantsPath, constantsVersion, packageJson, packagePath, packageVersion };
}

export async function checkReleaseVersion(root = process.cwd(), expectedVersion) {
  const metadata = await readReleaseMetadata(root);
  const normalizedExpected =
    expectedVersion === undefined ? undefined : normalizeReleaseVersion(expectedVersion);
  const version = normalizeReleaseVersion(metadata.packageVersion);

  if (metadata.constantsVersion !== version) {
    throw new Error(
      `package.json version (${version}) does not match APP_VERSION (${metadata.constantsVersion}).`,
    );
  }
  if (normalizedExpected !== undefined && version !== normalizedExpected) {
    throw new Error(`Expected release version ${normalizedExpected}, found ${version}.`);
  }
  return version;
}

export async function prepareReleaseVersion(root = process.cwd(), inputVersion) {
  const version = normalizeReleaseVersion(inputVersion);
  const metadata = await readReleaseMetadata(root);
  if (metadata.packageVersion === version && metadata.constantsVersion === version) {
    throw new Error(`Release version is already ${version}.`);
  }

  metadata.packageJson.version = version;
  await writeFile(metadata.packagePath, `${JSON.stringify(metadata.packageJson, null, 2)}\n`);

  const constants = await readFile(metadata.constantsPath, "utf8");
  const updatedConstants = constants.replace(
    constantsVersionPattern,
    `export const APP_VERSION = "${version}";`,
  );
  if (updatedConstants === constants) {
    throw new Error("Unable to update APP_VERSION in src/shared/constants.ts.");
  }
  await writeFile(metadata.constantsPath, updatedConstants);

  return version;
}

export async function main(argv) {
  const [command, version] = argv;
  switch (command) {
    case "check":
      console.log(await checkReleaseVersion(process.cwd(), version));
      break;
    case "prepare":
      console.log(await prepareReleaseVersion(process.cwd(), version));
      break;
    case "print":
      console.log(await checkReleaseVersion(process.cwd()));
      break;
    default:
      throw new Error("Usage: release-version.mjs <prepare VERSION|check [VERSION]|print>");
  }
}

/* v8 ignore start */
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
/* v8 ignore stop */
