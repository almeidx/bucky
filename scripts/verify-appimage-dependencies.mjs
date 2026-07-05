import { readFile, readdir, stat } from "node:fs/promises";
import { builtinModules } from "node:module";
import { dirname, join } from "node:path";

const nodeBuiltinDependencies = new Set(
  builtinModules.map((name) => (name.startsWith("node:") ? name.slice(5) : name)),
);

export async function requirePackagedDependencyGraph(appDir, failures) {
  const manifests = [
    {
      dir: appDir,
      packageJsonPath: join(appDir, "package.json"),
    },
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
        if (!scopedEntry.isDirectory()) {
          continue;
        }
        await collectPackageManifest(join(entryPath, scopedEntry.name), manifests);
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
