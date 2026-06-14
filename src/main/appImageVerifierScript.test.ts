import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

type PackageMetadata = {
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

type PackagedPaths = {
  appImagePath: string;
  asarPath: string;
  licensePath: string;
};

type VerifierModule = {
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

type RendererViteModule = {
  packagedRendererCspPlugin(): {
    apply?: unknown;
    transformIndexHtml?: unknown;
  };
};

describe("AppImage verifier script", () => {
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

  it("requires runtime modules that the packaged main process loads", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    expect(verifier.requiredAsarEntries).toContain(
      "/node_modules/@aws/lambda-invoke-store/dist-cjs/invoke-store.js",
    );

    verifier.requireAsarEntries(
      [
        "/dist/main/index.js",
        "/dist/preload/index.cjs",
        "/dist/renderer/index.html",
        "/node_modules/keytar/build/Release/keytar.node",
        "/package.json",
        "/LICENSE",
      ].join("\n"),
      failures,
    );

    expect(failures).toEqual([
      "packaged app.asar is missing /node_modules/@aws/lambda-invoke-store/dist-cjs/invoke-store.js",
    ]);
  });

  it("uses the declared asar library instead of a transitive pnpm exec bin", async () => {
    const script = await readFile("scripts/verify-appimage.mjs", "utf8");
    const packageMetadata = JSON.parse(await readFile("package.json", "utf8"));

    expect(packageMetadata.devDependencies["@electron/asar"]).toBe("3.4.1");
    expect(script).toContain('from "@electron/asar"');
    expect(script).not.toContain("pnpm exec asar");
    expect(script).not.toContain('["exec", "asar"');
  });

  it("reports missing non-optional packaged dependencies", async () => {
    const verifier = await loadVerifier();
    const appDir = await mkdtemp(join(tmpdir(), "bucky-appimage-verifier-"));
    const failures: string[] = [];
    try {
      await writePackage(appDir, {
        name: "packaged-app",
        dependencies: {
          "root-runtime": "1.0.0",
        },
      });
      await writePackage(join(appDir, "node_modules/root-runtime"), {
        name: "root-runtime",
        dependencies: {
          "missing-runtime": "1.0.0",
        },
      });
      await writePackage(join(appDir, "node_modules/optional-runtime"), {
        name: "optional-runtime",
        optionalDependencies: {
          "missing-native": "1.0.0",
        },
      });

      await verifier.requirePackagedDependencyGraph(appDir, failures);
    } finally {
      await rm(appDir, { force: true, recursive: true });
    }

    expect(failures).toEqual([
      "packaged app.asar dependency root-runtime is missing missing-runtime",
    ]);
  });

  it("falls back to package directories when packaged manifests omit names", async () => {
    const verifier = await loadVerifier();
    const appDir = await mkdtemp(join(tmpdir(), "bucky-appimage-verifier-"));
    const failures: string[] = [];
    try {
      await writePackage(appDir, {
        name: "packaged-app",
        dependencies: {
          "unnamed-runtime": "1.0.0",
        },
      });
      await writePackage(join(appDir, "node_modules/unnamed-runtime"), {
        dependencies: {
          "missing-runtime": "1.0.0",
        },
      });

      await verifier.requirePackagedDependencyGraph(appDir, failures);
    } finally {
      await rm(appDir, { force: true, recursive: true });
    }

    expect(failures).toEqual([
      `packaged app.asar dependency ${join(
        appDir,
        "node_modules/unnamed-runtime",
      )} is missing missing-runtime`,
    ]);
  });

  it("accepts packaged dependencies resolved from the app node_modules tree", async () => {
    const verifier = await loadVerifier();
    const appDir = await mkdtemp(join(tmpdir(), "bucky-appimage-verifier-"));
    const failures: string[] = [];
    try {
      await writePackage(appDir, {
        name: "packaged-app",
        dependencies: {
          "root-runtime": "1.0.0",
        },
      });
      await writePackage(join(appDir, "node_modules/root-runtime"), {
        name: "root-runtime",
        dependencies: {
          "shared-runtime": "1.0.0",
        },
      });
      await writePackage(join(appDir, "node_modules/shared-runtime"), {
        name: "shared-runtime",
      });

      await verifier.requirePackagedDependencyGraph(appDir, failures);
    } finally {
      await rm(appDir, { force: true, recursive: true });
    }

    expect(failures).toEqual([]);
  });

  it("walks scoped packaged dependency manifests", async () => {
    const verifier = await loadVerifier();
    const appDir = await mkdtemp(join(tmpdir(), "bucky-appimage-verifier-"));
    const failures: string[] = [];
    try {
      await writePackage(appDir, {
        name: "packaged-app",
        dependencies: {
          "@scope/runtime": "1.0.0",
        },
      });
      await writePackage(join(appDir, "node_modules/@scope/runtime"), {
        name: "@scope/runtime",
        dependencies: {
          "shared-runtime": "1.0.0",
        },
      });
      await writePackage(join(appDir, "node_modules/shared-runtime"), {
        name: "shared-runtime",
      });
      await writeFile(join(appDir, "node_modules/not-a-package.txt"), "ignored\n");
      await writePackage(join(appDir, "node_modules/.pnpm/hidden-runtime"), {
        name: "hidden-runtime",
        dependencies: {
          "missing-hidden-runtime": "1.0.0",
        },
      });
      await mkdir(join(appDir, "node_modules/@ignored/not-a-package"), { recursive: true });
      await writeFile(join(appDir, "node_modules/@ignored/readme.txt"), "ignored\n");

      await verifier.requirePackagedDependencyGraph(appDir, failures);
    } finally {
      await rm(appDir, { force: true, recursive: true });
    }

    expect(failures).toEqual([]);
  });

  it("accepts dependencies satisfied by Node builtins", async () => {
    const verifier = await loadVerifier();
    const appDir = await mkdtemp(join(tmpdir(), "bucky-appimage-verifier-"));
    const failures: string[] = [];
    try {
      await writePackage(appDir, {
        name: "packaged-app",
        dependencies: {
          "builtin-consumer": "1.0.0",
        },
      });
      await writePackage(join(appDir, "node_modules/builtin-consumer"), {
        name: "builtin-consumer",
        dependencies: {
          buffer: "5.0.0",
        },
      });

      await verifier.requirePackagedDependencyGraph(appDir, failures);
    } finally {
      await rm(appDir, { force: true, recursive: true });
    }

    expect(failures).toEqual([]);
  });

  it("stops relative packaged dependency resolution at the filesystem root guard", async () => {
    const verifier = await loadVerifier();
    const appDir = await mkdtemp(join(tmpdir(), "bucky-appimage-verifier-relative-"));
    const previousCwd = process.cwd();
    const failures: string[] = [];
    try {
      process.chdir(appDir);
      await writePackage(".", {
        name: "packaged-app",
        dependencies: {
          "root-runtime": "1.0.0",
        },
      });
      await writePackage(join("node_modules", "root-runtime"), {
        name: "root-runtime",
        dependencies: {
          "missing-runtime": "1.0.0",
        },
      });

      await verifier.requirePackagedDependencyGraph("", failures);
    } finally {
      process.chdir(previousCwd);
      await rm(appDir, { force: true, recursive: true });
    }

    expect(failures).toEqual([
      "packaged app.asar dependency root-runtime is missing missing-runtime",
    ]);
  });

  it("validates AppImage runtime metadata command output", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.requireAppImageRuntimeMetadata("Version: effcebc\n", "188392\n", "AppImage", failures);

    expect(failures).toEqual([]);

    verifier.requireAppImageRuntimeMetadata("not-version\n", "0\n", "AppImage", failures);

    expect(failures).toEqual([
      "AppImage runtime did not report an AppImageKit version",
      "AppImage runtime did not report a valid filesystem offset",
    ]);

    const blankOffsetFailures: string[] = [];
    verifier.requireAppImageRuntimeMetadata(
      "Version: effcebc\n",
      " \n",
      "AppImage",
      blankOffsetFailures,
    );

    expect(blankOffsetFailures).toEqual([
      "AppImage runtime did not report a valid filesystem offset",
    ]);
  });

  it("accepts the packaged renderer CSP used by the app shell", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.requireRendererSecurityPolicy(
      [
        "<!doctype html>",
        '<meta http-equiv="Content-Security-Policy" content="',
        "default-src 'self'; ",
        "script-src 'self'; ",
        "style-src 'self' 'unsafe-inline'; ",
        "img-src 'self' data:; ",
        "font-src 'self'; ",
        "connect-src 'self'; ",
        "object-src 'none'; ",
        "frame-src 'none'; ",
        "child-src 'none'; ",
        "worker-src 'none'; ",
        "media-src 'none'; ",
        "base-uri 'none'; ",
        "form-action 'none'; ",
        "manifest-src 'self'",
        '">',
      ].join(""),
      "renderer",
      failures,
    );

    expect(failures).toEqual([]);
  });

  it("reports missing and unsafe packaged renderer CSP directives", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.requireRendererSecurityPolicy(
      [
        '<meta http-equiv="Content-Security-Policy" content="',
        "default-src 'self'; ",
        "script-src 'self' 'unsafe-inline'; ",
        "img-src 'self'; ",
        "object-src 'none'",
        '">',
      ].join(""),
      "renderer",
      failures,
    );

    expect(failures).toEqual([
      "renderer CSP is missing directive: style-src 'self' 'unsafe-inline'",
      "renderer CSP is missing directive: img-src 'self' data:",
      "renderer CSP is missing directive: font-src 'self'",
      "renderer CSP is missing directive: connect-src 'self'",
      "renderer CSP is missing directive: frame-src 'none'",
      "renderer CSP is missing directive: child-src 'none'",
      "renderer CSP is missing directive: worker-src 'none'",
      "renderer CSP is missing directive: media-src 'none'",
      "renderer CSP is missing directive: base-uri 'none'",
      "renderer CSP is missing directive: form-action 'none'",
      "renderer CSP is missing directive: manifest-src 'self'",
      "renderer CSP allows unsafe script execution",
    ]);

    const noCspFailures: string[] = [];
    verifier.requireRendererSecurityPolicy("<!doctype html>", "renderer", noCspFailures);

    expect(noCspFailures).toEqual(["renderer is missing a Content-Security-Policy meta tag"]);
  });

  it("rejects packaged renderer CSPs that allow the local dev server", async () => {
    const verifier = await loadVerifier();

    for (const devEndpoint of ["ws://127.0.0.1:5173", "wss://[::1]"]) {
      const failures: string[] = [];

      verifier.requireRendererSecurityPolicy(
        [
          '<meta http-equiv="Content-Security-Policy" content="',
          "default-src 'self'; ",
          "script-src 'self'; ",
          "style-src 'self' 'unsafe-inline'; ",
          "img-src 'self' data:; ",
          "font-src 'self'; ",
          `connect-src 'self' ${devEndpoint}; `,
          "object-src 'none'; ",
          "frame-src 'none'; ",
          "child-src 'none'; ",
          "worker-src 'none'; ",
          "media-src 'none'; ",
          "base-uri 'none'; ",
          "form-action 'none'; ",
          "manifest-src 'self'",
          '">',
        ].join(""),
        "packaged renderer",
        failures,
      );

      expect(failures).toEqual(["packaged renderer CSP allows local dev-server connections"]);
    }
  });

  it("strips the dev-server CSP connection from production renderer builds", async () => {
    const viteConfig = await loadRendererViteConfig();
    const plugin = viteConfig.packagedRendererCspPlugin();
    const transform = plugin.transformIndexHtml;

    expect(plugin.apply).toBe("build");
    expect(typeof transform).toBe("function");
    const html = [
      '<meta http-equiv="Content-Security-Policy" content="',
      "default-src 'self'; ",
      "connect-src 'self' ws://127.0.0.1:5173; ",
      "object-src 'none'",
      '">',
    ].join("");
    const transformed = await (transform as (html: string) => string | Promise<string>)(html);

    expect(transformed).toContain("connect-src 'self';");
    expect(transformed).not.toContain("ws://127.0.0.1:5173");
  });
});

async function loadVerifier(): Promise<VerifierModule> {
  return (await import(
    new URL("../../scripts/verify-appimage.mjs", import.meta.url).href
  )) as VerifierModule;
}

async function loadRendererViteConfig(): Promise<RendererViteModule> {
  return (await import(
    new URL("../../vite.config.ts", import.meta.url).href
  )) as RendererViteModule;
}

async function writePackage(dir: string, packageJson: Record<string, unknown>) {
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "package.json"), `${JSON.stringify(packageJson)}\n`);
}
