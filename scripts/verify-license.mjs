#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const EXPECTED_LICENSE = "GPL-3.0-only";
const GPL_V3_MARKERS = [
  "GNU GENERAL PUBLIC LICENSE\nVersion 3, 29 June 2007",
  "TERMS AND CONDITIONS",
  "END OF TERMS AND CONDITIONS",
  "How to Apply These Terms to Your New Programs",
];

export function inspectPackageLicense(packageMetadata, failures) {
  const license = packageMetadata?.license;
  if (license !== EXPECTED_LICENSE) {
    failures.push(
      typeof license === "string"
        ? `package.json license must be ${EXPECTED_LICENSE} (found ${license})`
        : `package.json license must be ${EXPECTED_LICENSE}`,
    );
  }

  const files = packageMetadata?.build?.files;
  if (Array.isArray(files) && files.every((entry) => entry !== "LICENSE")) {
    failures.push("electron-builder build.files must include LICENSE");
  }
}

export function inspectGplV3Text(content, label, failures) {
  if (content.length < 30_000) {
    failures.push(`${label} does not contain the full GPLv3 text`);
  }
  for (const marker of GPL_V3_MARKERS) {
    if (!content.includes(marker)) {
      failures.push(`${label} is missing GPLv3 marker: ${marker}`);
    }
  }
}

export async function verifyLicense(root = process.cwd()) {
  const failures = [];
  const packagePath = resolve(root, "package.json");
  const licensePath = resolve(root, "LICENSE");
  const packageMetadata = JSON.parse(await readFile(packagePath, "utf8"));
  inspectPackageLicense(packageMetadata, failures);

  try {
    inspectGplV3Text(await readFile(licensePath, "utf8"), "LICENSE", failures);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    failures.push(`Unable to inspect LICENSE: ${message}`);
  }

  if (failures.length > 0) {
    throw new Error(failures.join("\n"));
  }
  return { license: packageMetadata.license };
}

/* v8 ignore start */
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const { license } = await verifyLicense();
    console.log(`Verified ${license} package metadata and full GPLv3 license text.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
/* v8 ignore stop */
