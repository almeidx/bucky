import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadVerifier, type PackageMetadata } from "./appImageVerifierScriptTestHarness.js";

describe("AppImage verifier artifact architectures", () => {
  it("falls back to the environment architecture when no AppImage target arch is configured", async () => {
    const verifier = await loadVerifier();
    const root = "/tmp/bucky-package";
    const previousArch = process.env.npm_config_arch;
    process.env.npm_config_arch = "x64";
    try {
      expect(
        verifier.resolvePackagedPaths(root, {
          name: "bucky-electron",
          version: "4.0.0",
          build: {
            artifactName: "${name}-${version}-${arch}.${ext}",
            linux: {
              target: [
                "AppImage",
                {
                  target: "deb",
                  arch: ["x64"],
                },
                {
                  target: "AppImage",
                  arch: [""],
                },
              ],
            },
          },
        }).appImagePath,
      ).toBe(join(root, "release", "bucky-electron-4.0.0-x86_64.AppImage"));
    } finally {
      if (previousArch === undefined) {
        delete process.env.npm_config_arch;
      } else {
        process.env.npm_config_arch = previousArch;
      }
    }
  });

  it("falls back to the process architecture when no artifact arch is configured", async () => {
    const verifier = await loadVerifier();
    const root = "/tmp/bucky-package";
    const previousArch = process.env.npm_config_arch;
    const expectedArch = process.arch === "x64" ? "x86_64" : process.arch;
    delete process.env.npm_config_arch;
    try {
      expect(
        verifier.resolvePackagedPaths(root, {
          name: "bucky-electron",
          version: "4.1.0",
          build: {
            artifactName: "${name}-${version}-${arch}.${ext}",
            linux: {
              target: {
                target: "AppImage",
              },
            },
          },
        }).appImagePath,
      ).toBe(join(root, "release", `bucky-electron-4.1.0-${expectedArch}.AppImage`));
    } finally {
      if (previousArch === undefined) {
        delete process.env.npm_config_arch;
      } else {
        process.env.npm_config_arch = previousArch;
      }
    }
  });

  it("honors explicit and configured AppImage artifact architectures", async () => {
    const verifier = await loadVerifier();
    const root = "/tmp/bucky-package";
    const metadata: PackageMetadata = {
      name: "bucky-electron",
      version: "5.0.0",
      build: {
        artifactName: "${productName}-${version}-${arch}.${ext}",
        linux: {
          target: {
            target: "AppImage",
            arch: "arm64",
          },
        },
        productName: "Bucky",
      },
    };

    expect(verifier.resolvePackagedPaths(root, metadata).appImagePath).toBe(
      join(root, "release", "Bucky-5.0.0-arm64.AppImage"),
    );
    expect(verifier.resolvePackagedPaths(root, metadata, { arch: "x64" }).appImagePath).toBe(
      join(root, "release", "Bucky-5.0.0-x86_64.AppImage"),
    );
  });
});
