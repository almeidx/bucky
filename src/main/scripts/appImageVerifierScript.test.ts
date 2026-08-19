import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  loadRendererViteConfig,
  loadVerifier,
  type PackagedPaths,
  type PackageMetadata,
  writePackage,
} from "./appImageVerifierScriptTestHarness.js";

const packageRoot = "/tmp/bucky-package";
const processArtifactArch = process.arch === "x64" ? "x86_64" : process.arch;

const packagedCspDirectives = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-src 'none'",
  "child-src 'none'",
  "worker-src 'none'",
  "media-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "manifest-src 'self'",
];

function expectedPackagedPaths(artifactName: string): PackagedPaths {
  return {
    appImagePath: join(packageRoot, "release", artifactName),
    asarPath: join(packageRoot, "release/linux-unpacked/resources/app.asar"),
    licensePath: join(packageRoot, "LICENSE"),
  };
}

function withNpmConfigArch<T>(arch: string | undefined, run: () => T): T {
  const previousArch = process.env.npm_config_arch;
  if (arch === undefined) {
    delete process.env.npm_config_arch;
  } else {
    process.env.npm_config_arch = arch;
  }
  try {
    return run();
  } finally {
    if (previousArch === undefined) {
      delete process.env.npm_config_arch;
    } else {
      process.env.npm_config_arch = previousArch;
    }
  }
}

function cspMetaHtml(directives: string[]): string {
  return `<meta http-equiv="Content-Security-Policy" content="${directives.join("; ")}">`;
}

async function withTempDir<T>(prefix: string, run: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  try {
    return await run(dir);
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
}

describe("AppImage verifier packaged asar contents", () => {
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
});

describe("AppImage verifier artifact paths", () => {
  const resolveCases: Array<{
    expected: PackagedPaths;
    metadata: PackageMetadata;
    npmConfigArch?: string;
    options?: { arch?: string };
    scenario: string;
  }> = [
    {
      expected: expectedPackagedPaths("Bucky-2.3.4-x86_64.AppImage"),
      metadata: {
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
      },
      scenario: "derives artifact names from package metadata",
    },
    {
      expected: expectedPackagedPaths("bucky-electron-3.0.0.AppImage"),
      metadata: {
        name: "bucky-electron",
        version: "3.0.0",
      },
      scenario: "falls back to the package name when no build config exists",
    },
    {
      expected: expectedPackagedPaths("Bucky-3.1.0-x86_64.AppImage"),
      metadata: {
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
      },
      scenario: "uses the product name when package metadata is unnamed",
    },
    {
      expected: expectedPackagedPaths("bucky-electron-4.0.0-x86_64.AppImage"),
      metadata: {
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
      },
      npmConfigArch: "x64",
      scenario: "falls back to the environment architecture when no target arch is configured",
    },
    {
      expected: expectedPackagedPaths(`bucky-electron-4.1.0-${processArtifactArch}.AppImage`),
      metadata: {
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
      },
      scenario: "falls back to the process architecture when no artifact arch is configured",
    },
    {
      expected: expectedPackagedPaths("Bucky-5.0.0-arm64.AppImage"),
      metadata: {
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
      },
      scenario: "honors the configured AppImage artifact architecture",
    },
    {
      expected: expectedPackagedPaths("Bucky-5.0.0-x86_64.AppImage"),
      metadata: {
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
      },
      options: { arch: "x64" },
      scenario: "prefers an explicitly requested architecture over the configured one",
    },
  ];

  it.each(resolveCases)("$scenario", async ({ expected, metadata, npmConfigArch, options }) => {
    const verifier = await loadVerifier();

    expect(
      withNpmConfigArch(npmConfigArch, () =>
        verifier.resolvePackagedPaths(packageRoot, metadata, options),
      ),
    ).toEqual(expected);
  });

  it.each([
    {
      message: "package.json must define a version.",
      metadata: { name: "bucky-electron" },
      scenario: "a missing version",
    },
    {
      message: "package.json must define a package name or build.productName.",
      metadata: { version: "3.0.0" },
      scenario: "no package name or product name",
    },
  ])("rejects package metadata with $scenario", async ({ message, metadata }) => {
    const verifier = await loadVerifier();

    expect(() => verifier.resolvePackagedPaths(packageRoot, metadata)).toThrow(message);
  });

  it("rejects stale AppImage artifacts before upload", async () => {
    const verifier = await loadVerifier();
    const expected = join(packageRoot, "release", "Bucky-5.0.0-x86_64.AppImage");
    const failures: string[] = [];

    verifier.requireOnlyExpectedAppImages(
      [
        expected,
        expected,
        join(packageRoot, "release", "Bucky-5.0.0.AppImage"),
        join(packageRoot, "release", "Bucky-5.0.0-arm64.AppImage"),
      ],
      expected,
      failures,
    );

    expect(failures).toEqual([
      `release contains unexpected AppImage artifact: ${join(
        packageRoot,
        "release",
        "Bucky-5.0.0-arm64.AppImage",
      )}`,
      `release contains unexpected AppImage artifact: ${join(
        packageRoot,
        "release",
        "Bucky-5.0.0.AppImage",
      )}`,
    ]);
  });
});

describe("AppImage verifier renderer CSP", () => {
  it("accepts the packaged renderer CSP used by the app shell", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.requireRendererSecurityPolicy(
      `<!doctype html>${cspMetaHtml(packagedCspDirectives)}`,
      "renderer",
      failures,
    );

    expect(failures).toEqual([]);
  });

  it("reports missing and unsafe packaged renderer CSP directives", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.requireRendererSecurityPolicy(
      cspMetaHtml([
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline'",
        "img-src 'self'",
        "object-src 'none'",
      ]),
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

  it.each([{ devEndpoint: "ws://127.0.0.1:5173" }, { devEndpoint: "wss://[::1]" }])(
    "rejects a packaged renderer CSP that allows $devEndpoint",
    async ({ devEndpoint }) => {
      const verifier = await loadVerifier();
      const failures: string[] = [];

      verifier.requireRendererSecurityPolicy(
        cspMetaHtml(
          packagedCspDirectives.map((directive) =>
            directive === "connect-src 'self'" ? `connect-src 'self' ${devEndpoint}` : directive,
          ),
        ),
        "packaged renderer",
        failures,
      );

      expect(failures).toEqual(["packaged renderer CSP allows local dev-server connections"]);
    },
  );

  it("strips the dev-server CSP connection from production renderer builds", async () => {
    const viteConfig = await loadRendererViteConfig();
    const plugin = viteConfig.packagedRendererCspPlugin();
    const transform = plugin.transformIndexHtml;

    expect(plugin.apply).toBe("build");
    expect(typeof transform).toBe("function");
    const html = cspMetaHtml([
      "default-src 'self'",
      "connect-src 'self' ws://127.0.0.1:5173",
      "object-src 'none'",
    ]);
    const transformed = await (transform as (html: string) => string | Promise<string>)(html);

    expect(transformed).toContain("connect-src 'self';");
    expect(transformed).not.toContain("ws://127.0.0.1:5173");
  });
});

describe("AppImage verifier packaged dependency graph", () => {
  const dependencyGraphCases: Array<{
    expectedFailures: (appDir: string) => string[];
    extraDirectories?: string[];
    extraFiles?: string[];
    packages: Array<[string, Record<string, unknown>]>;
    scenario: string;
  }> = [
    {
      expectedFailures: () => [],
      packages: [
        [".", { name: "packaged-app", dependencies: { "root-runtime": "1.0.0" } }],
        [
          "node_modules/root-runtime",
          { name: "root-runtime", dependencies: { "shared-runtime": "1.0.0" } },
        ],
        ["node_modules/shared-runtime", { name: "shared-runtime" }],
      ],
      scenario: "accepts packaged dependencies resolved from the app node_modules tree",
    },
    {
      expectedFailures: () => [],
      extraDirectories: ["node_modules/@ignored/not-a-package"],
      extraFiles: ["node_modules/not-a-package.txt", "node_modules/@ignored/readme.txt"],
      packages: [
        [".", { name: "packaged-app", dependencies: { "@scope/runtime": "1.0.0" } }],
        [
          "node_modules/@scope/runtime",
          { name: "@scope/runtime", dependencies: { "shared-runtime": "1.0.0" } },
        ],
        ["node_modules/shared-runtime", { name: "shared-runtime" }],
        [
          "node_modules/.pnpm/hidden-runtime",
          { name: "hidden-runtime", dependencies: { "missing-hidden-runtime": "1.0.0" } },
        ],
      ],
      scenario: "walks scoped packaged dependency manifests and ignores non-package entries",
    },
    {
      expectedFailures: () => [],
      packages: [
        [".", { name: "packaged-app", dependencies: { "builtin-consumer": "1.0.0" } }],
        [
          "node_modules/builtin-consumer",
          { name: "builtin-consumer", dependencies: { buffer: "5.0.0" } },
        ],
      ],
      scenario: "accepts dependencies satisfied by Node builtins",
    },
    {
      expectedFailures: () => [
        "packaged app.asar dependency root-runtime is missing missing-runtime",
      ],
      packages: [
        [".", { name: "packaged-app", dependencies: { "root-runtime": "1.0.0" } }],
        [
          "node_modules/root-runtime",
          { name: "root-runtime", dependencies: { "missing-runtime": "1.0.0" } },
        ],
        [
          "node_modules/optional-runtime",
          { name: "optional-runtime", optionalDependencies: { "missing-native": "1.0.0" } },
        ],
      ],
      scenario: "reports missing non-optional packaged dependencies",
    },
    {
      expectedFailures: (appDir) => [
        `packaged app.asar dependency ${join(
          appDir,
          "node_modules/unnamed-runtime",
        )} is missing missing-runtime`,
      ],
      packages: [
        [".", { name: "packaged-app", dependencies: { "unnamed-runtime": "1.0.0" } }],
        ["node_modules/unnamed-runtime", { dependencies: { "missing-runtime": "1.0.0" } }],
      ],
      scenario: "falls back to package directories when packaged manifests omit names",
    },
  ];

  it.each(dependencyGraphCases)(
    "$scenario",
    async ({ expectedFailures, extraDirectories, extraFiles, packages }) => {
      const verifier = await loadVerifier();
      const failures: string[] = [];

      await withTempDir("bucky-appimage-verifier-", async (appDir) => {
        for (const [relativeDir, packageJson] of packages) {
          await writePackage(join(appDir, relativeDir), packageJson);
        }
        for (const relativeDir of extraDirectories ?? []) {
          await mkdir(join(appDir, relativeDir), { recursive: true });
        }
        for (const relativeFile of extraFiles ?? []) {
          await writeFile(join(appDir, relativeFile), "ignored\n");
        }

        await verifier.requirePackagedDependencyGraph(appDir, failures);

        expect(failures).toEqual(expectedFailures(appDir));
      });
    },
  );

  it("stops relative packaged dependency resolution at the filesystem root guard", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    await withTempDir("bucky-appimage-verifier-relative-", async (appDir) => {
      const previousCwd = process.cwd();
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
      }
    });

    expect(failures).toEqual([
      "packaged app.asar dependency root-runtime is missing missing-runtime",
    ]);
  });
});

describe("AppImage packaging artifact cleanup", () => {
  it("treats a missing release directory as already clean", async () => {
    const verifier = await loadVerifier();

    await withTempDir("bucky-appimage-clean-empty-", async (root) => {
      await expect(verifier.listAppImageArtifacts(root)).resolves.toEqual([]);
      await expect(verifier.cleanAppImageArtifacts(root)).resolves.toEqual([]);
    });
  });

  it("surfaces unexpected release directory read failures", async () => {
    const verifier = await loadVerifier();

    await withTempDir("bucky-appimage-clean-invalid-", async (root) => {
      await writeFile(join(root, "release"), "not a directory\n");

      await expect(verifier.listAppImageArtifacts(root)).rejects.toMatchObject({
        code: "ENOTDIR",
      });
    });
  });

  it("cleans only top-level AppImage artifacts before packaging", async () => {
    const verifier = await loadVerifier();

    await withTempDir("bucky-appimage-clean-", async (root) => {
      const releaseDir = join(root, "release");
      const staleArtifact = join(releaseDir, "Bucky-0.1.0.AppImage");
      const currentArtifact = join(releaseDir, "Bucky-0.1.0-x86_64.AppImage");
      const notesFile = join(releaseDir, "notes.txt");
      const nestedDirectory = join(releaseDir, "directory.AppImage");

      await mkdir(nestedDirectory, { recursive: true });
      await writeFile(staleArtifact, "stale\n");
      await writeFile(currentArtifact, "current\n");
      await writeFile(notesFile, "keep\n");

      await expect(verifier.listAppImageArtifacts(root)).resolves.toEqual([
        currentArtifact,
        staleArtifact,
      ]);
      await expect(verifier.cleanAppImageArtifacts(root)).resolves.toEqual([
        currentArtifact,
        staleArtifact,
      ]);

      await expect(stat(staleArtifact)).rejects.toMatchObject({ code: "ENOENT" });
      await expect(stat(currentArtifact)).rejects.toMatchObject({ code: "ENOENT" });
      await expect(stat(notesFile)).resolves.toMatchObject({ size: 5 });
      await expect(stat(nestedDirectory)).resolves.toMatchObject({
        isDirectory: expect.any(Function),
      });
    });
  });
});
