import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadVerifier } from "./appImageVerifierScriptTestHarness.js";

describe("AppImage verifier artifact paths", () => {
  it("derives AppImage artifact paths from package metadata", async () => {
    const verifier = await loadVerifier();
    const root = "/tmp/bucky-package";

    const paths = verifier.resolvePackagedPaths(root, {
      name: "bucky-electron",
      version: "2.3.4",
      build: {
        artifactName: "${productName}-${version}-${arch}.${ext}",
        linux: {
          target: [
            {
              target: "AppImage",
              arch: ["x64"],
            },
          ],
        },
        productName: "Bucky",
      },
    });

    expect(paths).toEqual({
      appImagePath: join(root, "release", "Bucky-2.3.4-x86_64.AppImage"),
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

  it("uses the product name for artifact names when package metadata is unnamed", async () => {
    const verifier = await loadVerifier();
    const root = "/tmp/bucky-package";

    expect(
      verifier.resolvePackagedPaths(root, {
        version: "3.1.0",
        build: {
          artifactName: "${name}-${version}-${arch}.${ext}",
          linux: {
            target: {
              target: "AppImage",
              arch: "x64",
            },
          },
          productName: "Bucky",
        },
      }).appImagePath,
    ).toBe(join(root, "release", "Bucky-3.1.0-x86_64.AppImage"));
  });

  it("rejects stale AppImage artifacts before upload", async () => {
    const verifier = await loadVerifier();
    const root = "/tmp/bucky-package";
    const expected = join(root, "release", "Bucky-5.0.0-x86_64.AppImage");
    const failures: string[] = [];

    verifier.requireOnlyExpectedAppImages(
      [
        expected,
        expected,
        join(root, "release", "Bucky-5.0.0.AppImage"),
        join(root, "release", "Bucky-5.0.0-arm64.AppImage"),
      ],
      expected,
      failures,
    );

    expect(failures).toEqual([
      `release contains unexpected AppImage artifact: ${join(
        root,
        "release",
        "Bucky-5.0.0-arm64.AppImage",
      )}`,
      `release contains unexpected AppImage artifact: ${join(
        root,
        "release",
        "Bucky-5.0.0.AppImage",
      )}`,
    ]);
  });
});
