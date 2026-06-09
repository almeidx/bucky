#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

export function resolvePackagedPaths(root, packageMetadata) {
  const productName =
    nonEmptyString(packageMetadata?.build?.productName) ?? nonEmptyString(packageMetadata?.name);
  const version = nonEmptyString(packageMetadata?.version);
  if (!productName) {
    throw new Error("package.json must define a package name or build.productName.");
  }
  if (!version) {
    throw new Error("package.json must define a version.");
  }
  return {
    appImagePath: resolve(root, "release", `${productName}-${version}.AppImage`),
    asarPath: resolve(root, "release/linux-unpacked/resources/app.asar"),
    licensePath: resolve(root, "LICENSE"),
  };
}

function nonEmptyString(value) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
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

export async function verifyPackagedApp(root = process.cwd()) {
  const packagePath = resolve(root, "package.json");
  const packageMetadata = JSON.parse(await readFile(packagePath, "utf8"));
  const { appImagePath, asarPath, licensePath } = resolvePackagedPaths(root, packageMetadata);
  const failures = [];

  const appImage = await requireFile(appImagePath, "AppImage", failures);
  await requireFile(asarPath, "packaged app.asar", failures);
  await requireFile(licensePath, "repository LICENSE", failures);

  if (appImage && (appImage.mode & 0o111) === 0) {
    failures.push(`AppImage is not executable: ${appImagePath}`);
  }

  try {
    const license = await readFile(licensePath, "utf8");
    requireGplV3Text(license, "repository LICENSE", failures);
  } catch (error) {
    failures.push(`Unable to inspect repository LICENSE: ${error.message}`);
  }

  let asarList = "";
  try {
    asarList = execFileSync("pnpm", ["exec", "asar", "list", asarPath], {
      encoding: "utf8",
    });
  } catch (error) {
    failures.push(`Unable to inspect packaged app.asar: ${error.message}`);
  }

  const requiredEntries = [
    "/dist/main/index.js",
    "/dist/preload/index.cjs",
    "/dist/renderer/index.html",
    "/node_modules/keytar/build/Release/keytar.node",
    "/package.json",
    "/LICENSE",
  ];

  for (const entry of requiredEntries) {
    if (!asarList.includes(entry)) {
      failures.push(`packaged app.asar is missing ${entry}`);
    }
  }

  if (asarList.includes("/node_modules/usocket")) {
    failures.push("packaged app.asar includes the unused optional usocket module");
  }

  try {
    const extractedAsarDir = await mkdtemp(join(tmpdir(), "bucky-asar-"));
    try {
      execFileSync("pnpm", ["exec", "asar", "extract", asarPath, extractedAsarDir], {
        stdio: "ignore",
      });
      const packagedLicense = await readFile(join(extractedAsarDir, "LICENSE"), "utf8");
      requireGplV3Text(packagedLicense, "packaged LICENSE", failures);
    } finally {
      await rm(extractedAsarDir, { force: true, recursive: true });
    }
  } catch (error) {
    failures.push(`Unable to inspect packaged LICENSE: ${error.message}`);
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
