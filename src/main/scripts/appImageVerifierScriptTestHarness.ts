import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export type PackageMetadata = {
  name?: unknown;
  version?: unknown;
  build?: {
    artifactName?: unknown;
    linux?: {
      target?: unknown;
    };
    productName?: unknown;
  };
};

export type PackagedPaths = {
  appImagePath: string;
  asarPath: string;
  licensePath: string;
};

export type VerifierModule = {
  cleanAppImageArtifacts(root?: string): Promise<string[]>;
  listAppImageArtifacts(root?: string): Promise<string[]>;
  requiredAsarEntries: string[];
  requireAsarEntries(asarList: string, failures: string[]): void;
  requireAppImageRuntimeMetadata(
    versionOutput: string,
    offsetOutput: string,
    label: string,
    failures: string[],
  ): void;
  requireOnlyExpectedAppImages(
    appImagePaths: string[],
    expectedAppImagePath: string,
    failures: string[],
  ): void;
  requirePackagedDependencyGraph(appDir: string, failures: string[]): Promise<void>;
  requireRendererSecurityPolicy(html: string, label: string, failures: string[]): void;
  resolvePackagedPaths(
    root: string,
    packageMetadata: PackageMetadata,
    options?: { arch?: string },
  ): PackagedPaths;
};

export type RendererViteModule = {
  packagedRendererCspPlugin(): {
    apply?: unknown;
    transformIndexHtml?: unknown;
  };
};

export async function loadVerifier(): Promise<VerifierModule> {
  return (await import(
    new URL("../../../scripts/verify-appimage.mjs", import.meta.url).href
  )) as VerifierModule;
}

export async function loadRendererViteConfig(): Promise<RendererViteModule> {
  return (await import(
    new URL("../../../vite.config.ts", import.meta.url).href
  )) as RendererViteModule;
}

export async function writePackage(dir: string, packageJson: Record<string, unknown>) {
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "package.json"), `${JSON.stringify(packageJson)}\n`);
}
