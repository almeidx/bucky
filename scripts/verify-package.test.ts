import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { packagedRendererCspPlugin } from "../vite.config.js";
import * as verifier from "./verify-package.mjs";

async function writePackage(dir: string, packageJson: Record<string, unknown>) {
	await mkdir(dir, { recursive: true });
	await writeFile(join(dir, "package.json"), `${JSON.stringify(packageJson)}\n`);
}

const packageRoot = "/tmp/bucky-package";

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

describe("package verifier packaged contents", () => {
	it("requires runtime modules that the packaged main process loads", async () => {
		const failures: string[] = [];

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

	it("requires the app, its desktop entry and its icon in a package's file list", async () => {
		const { requiredPayloadEntries } = verifier.resolvePackagedPaths(packageRoot, {
			build: { productName: "Bucky" },
			name: "bucky",
			version: "2.3.4",
		});
		const failures: string[] = [];

		// rpm payloads list entries with a leading "./"; pacman packages list them bare.
		verifier.requirePackagePayload(
			[
				"./opt/Bucky/bucky",
				"./opt/Bucky/resources/app.asar",
				"usr/share/applications/bucky.desktop",
				"usr/share/icons/hicolor/512x512/apps/bucky.png",
				"",
			].join("\n"),
			requiredPayloadEntries,
			"package",
			failures,
		);

		expect(failures).toEqual([]);

		verifier.requirePackagePayload(
			["opt/Bucky/bucky", "opt/Bucky/resources/app.asar.unpacked/", ""].join("\n"),
			requiredPayloadEntries,
			"package",
			failures,
		);

		expect(failures).toEqual([
			"package is missing opt/Bucky/resources/app.asar",
			"package is missing usr/share/applications/bucky.desktop",
			"package is missing usr/share/icons/hicolor/512x512/apps/bucky.png",
		]);
	});
});

describe("package verifier artifact paths", () => {
	it("derives the package, executable and asar paths from package metadata", async () => {
		const paths = verifier.resolvePackagedPaths(packageRoot, { name: "bucky", version: "2.3.4-alpha.1" });

		expect(paths).toMatchObject({
			asarPath: join(packageRoot, "release/linux-unpacked/resources/app.asar"),
			executablePath: join(packageRoot, "release/linux-unpacked/bucky"),
			licensePath: join(packageRoot, "LICENSE"),
			packagePaths: [
				join(packageRoot, "release/bucky-2.3.4-alpha.1.x86_64.rpm"),
				join(packageRoot, "release/bucky-2.3.4-alpha.1-x86_64.pkg.tar.xz"),
			],
		});
	});

	it.each([
		{
			message: "package.json must define a version.",
			metadata: { name: "bucky" },
			scenario: "a missing version",
		},
		{
			message: "package.json must define a package name.",
			metadata: { version: "3.0.0" },
			scenario: "no package name",
		},
	])("rejects package metadata with $scenario", async ({ message, metadata }) => {
		expect(() => verifier.resolvePackagedPaths(packageRoot, metadata)).toThrow(message);
	});

	it("rejects stale package artifacts before upload", async () => {
		const expected = [
			join(packageRoot, "release", "bucky-5.0.0.x86_64.rpm"),
			join(packageRoot, "release", "bucky-5.0.0-x86_64.pkg.tar.xz"),
		];
		const failures: string[] = [];

		verifier.requireOnlyExpectedPackages(
			[
				...expected,
				expected[0]!,
				join(packageRoot, "release", "bucky-4.9.0.x86_64.rpm"),
				join(packageRoot, "release", "bucky-4.9.0-x86_64.pkg.tar.xz"),
			],
			expected,
			failures,
		);

		expect(failures).toEqual([
			`release contains unexpected package artifact: ${join(packageRoot, "release", "bucky-4.9.0-x86_64.pkg.tar.xz")}`,
			`release contains unexpected package artifact: ${join(packageRoot, "release", "bucky-4.9.0.x86_64.rpm")}`,
		]);
	});
});

describe("package verifier renderer CSP", () => {
	it("accepts the packaged renderer CSP used by the app shell", async () => {
		const failures: string[] = [];

		verifier.requireRendererSecurityPolicy(
			`<!doctype html>${cspMetaHtml(packagedCspDirectives)}`,
			"renderer",
			failures,
		);

		expect(failures).toEqual([]);
	});

	it("reports missing and unsafe packaged renderer CSP directives", async () => {
		const failures: string[] = [];

		verifier.requireRendererSecurityPolicy(
			cspMetaHtml(["default-src 'self'", "script-src 'self' 'unsafe-inline'", "img-src 'self'", "object-src 'none'"]),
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
		const plugin = packagedRendererCspPlugin();
		const transform = plugin.transformIndexHtml;

		expect(plugin.apply).toBe("build");
		expect(typeof transform).toBe("function");
		const html = cspMetaHtml(["default-src 'self'", "connect-src 'self' ws://127.0.0.1:5173", "object-src 'none'"]);
		const transformed = await (transform as (html: string) => string | Promise<string>)(html);

		expect(transformed).toContain("connect-src 'self';");
		expect(transformed).not.toContain("ws://127.0.0.1:5173");
	});
});

describe("package verifier packaged dependency graph", () => {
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
				["node_modules/root-runtime", { name: "root-runtime", dependencies: { "shared-runtime": "1.0.0" } }],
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
				["node_modules/@scope/runtime", { name: "@scope/runtime", dependencies: { "shared-runtime": "1.0.0" } }],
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
				["node_modules/builtin-consumer", { name: "builtin-consumer", dependencies: { buffer: "5.0.0" } }],
			],
			scenario: "accepts dependencies satisfied by Node builtins",
		},
		{
			expectedFailures: () => ["packaged app.asar dependency root-runtime is missing missing-runtime"],
			packages: [
				[".", { name: "packaged-app", dependencies: { "root-runtime": "1.0.0" } }],
				["node_modules/root-runtime", { name: "root-runtime", dependencies: { "missing-runtime": "1.0.0" } }],
				[
					"node_modules/optional-runtime",
					{ name: "optional-runtime", optionalDependencies: { "missing-native": "1.0.0" } },
				],
			],
			scenario: "reports missing non-optional packaged dependencies",
		},
		{
			expectedFailures: (appDir) => [
				`packaged app.asar dependency ${join(appDir, "node_modules/unnamed-runtime")} is missing missing-runtime`,
			],
			packages: [
				[".", { name: "packaged-app", dependencies: { "unnamed-runtime": "1.0.0" } }],
				["node_modules/unnamed-runtime", { dependencies: { "missing-runtime": "1.0.0" } }],
			],
			scenario: "falls back to package directories when packaged manifests omit names",
		},
	];

	it.each(dependencyGraphCases)("$scenario", async ({ expectedFailures, extraDirectories, extraFiles, packages }) => {
		const failures: string[] = [];

		await withTempDir("bucky-package-verifier-", async (appDir) => {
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
	});

	it("stops relative packaged dependency resolution at the filesystem root guard", async () => {
		const failures: string[] = [];

		await withTempDir("bucky-package-verifier-relative-", async (appDir) => {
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

		expect(failures).toEqual(["packaged app.asar dependency root-runtime is missing missing-runtime"]);
	});
});

describe("package artifact cleanup", () => {
	it("treats a missing release directory as already clean", async () => {
		await withTempDir("bucky-package-clean-empty-", async (root) => {
			await expect(verifier.listPackageArtifacts(root)).resolves.toEqual([]);
			await expect(verifier.cleanPackageArtifacts(root)).resolves.toEqual([]);
		});
	});

	it("surfaces unexpected release directory read failures", async () => {
		await withTempDir("bucky-package-clean-invalid-", async (root) => {
			await writeFile(join(root, "release"), "not a directory\n");

			await expect(verifier.listPackageArtifacts(root)).rejects.toMatchObject({
				code: "ENOTDIR",
			});
		});
	});

	it("cleans only top-level package artifacts before packaging", async () => {
		await withTempDir("bucky-package-clean-", async (root) => {
			const releaseDir = join(root, "release");
			const artifacts = [join(releaseDir, "bucky-0.0.9.x86_64.rpm"), join(releaseDir, "bucky-0.1.0-x86_64.pkg.tar.xz")];
			const notesFile = join(releaseDir, "notes.txt");
			const nestedDirectory = join(releaseDir, "linux-unpacked.rpm");

			await mkdir(nestedDirectory, { recursive: true });
			await Promise.all(artifacts.map((artifact) => writeFile(artifact, "stale\n")));
			await writeFile(notesFile, "keep\n");

			await expect(verifier.listPackageArtifacts(root)).resolves.toEqual(artifacts);
			await expect(verifier.cleanPackageArtifacts(root)).resolves.toEqual(artifacts);

			for (const artifact of artifacts) {
				await expect(stat(artifact)).rejects.toMatchObject({ code: "ENOENT" });
			}
			await expect(stat(notesFile)).resolves.toMatchObject({ size: 5 });
			await expect(stat(nestedDirectory)).resolves.toMatchObject({
				isDirectory: expect.any(Function),
			});
		});
	});
});
