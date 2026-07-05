import { resolve } from "node:path";
import process from "node:process";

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

function nonEmptyString(value) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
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
