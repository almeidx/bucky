import { join } from "node:path";
import { describe, expect, it } from "vitest";

type PackageMetadata = {
  name?: unknown;
  version?: unknown;
  build?: {
    productName?: unknown;
  };
};

type PackagedPaths = {
  appImagePath: string;
  asarPath: string;
  licensePath: string;
};

type VerifierModule = {
  resolvePackagedPaths(root: string, packageMetadata: PackageMetadata): PackagedPaths;
};

describe("AppImage verifier script", () => {
  it("derives AppImage artifact paths from package metadata", async () => {
    const verifier = await loadVerifier();
    const root = "/tmp/bucky-package";

    const paths = verifier.resolvePackagedPaths(root, {
      name: "bucky-electron",
      version: "2.3.4",
      build: {
        productName: "Bucky",
      },
    });

    expect(paths).toEqual({
      appImagePath: join(root, "release", "Bucky-2.3.4.AppImage"),
      asarPath: join(root, "release/linux-unpacked/resources/app.asar"),
      licensePath: join(root, "LICENSE"),
    });
  });

  it("falls back to package name and rejects missing versions", async () => {
    const verifier = await loadVerifier();
    const root = "/tmp/bucky-package";

    expect(
      verifier.resolvePackagedPaths(root, {
        name: "bucky-electron",
        version: "3.0.0",
      }).appImagePath,
    ).toBe(join(root, "release", "bucky-electron-3.0.0.AppImage"));

    expect(() =>
      verifier.resolvePackagedPaths(root, {
        name: "bucky-electron",
      }),
    ).toThrow("package.json must define a version.");
    expect(() =>
      verifier.resolvePackagedPaths(root, {
        version: "3.0.0",
      }),
    ).toThrow("package.json must define a package name or build.productName.");
  });
});

async function loadVerifier(): Promise<VerifierModule> {
  return (await import(
    new URL("../../scripts/verify-appimage.mjs", import.meta.url).href
  )) as VerifierModule;
}
