#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = process.cwd();
const appImagePath = resolve(root, "release/Bucky-0.1.0.AppImage");
const asarPath = resolve(root, "release/linux-unpacked/resources/app.asar");
const licensePath = resolve(root, "LICENSE");
const failures = [];

async function requireFile(path, label) {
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

function requireGplV3Text(content, label) {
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

const appImage = await requireFile(appImagePath, "AppImage");
await requireFile(asarPath, "packaged app.asar");
await requireFile(licensePath, "repository LICENSE");

if (appImage && (appImage.mode & 0o111) === 0) {
  failures.push(`AppImage is not executable: ${appImagePath}`);
}

try {
  const license = await readFile(licensePath, "utf8");
  requireGplV3Text(license, "repository LICENSE");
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
    requireGplV3Text(packagedLicense, "packaged LICENSE");
  } finally {
    await rm(extractedAsarDir, { force: true, recursive: true });
  }
} catch (error) {
  failures.push(`Unable to inspect packaged LICENSE: ${error.message}`);
}

if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}

console.log(`Verified AppImage and packaged app.asar: ${appImagePath}`);
