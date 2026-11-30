#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { builtinModules } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { extractAll, listPackage } from "@electron/asar";

const nodeBuiltinDependencies = new Set(
	builtinModules.map((name) => (name.startsWith("node:") ? name.slice(5) : name)),
);

const requiredAsarEntries = [
	"/dist/main/index.js",
	"/dist/preload/index.cjs",
	"/dist/renderer/index.html",
	"/node_modules/@aws/lambda-invoke-store/dist-cjs/invoke-store.js",
	"/node_modules/keytar/build/Release/keytar.node",
	"/package.json",
	"/LICENSE",
];

// What electron-builder names the x64 rpm and pacman packages (see `build` in package.json).
const packageArtifactNames = [
	(name, version) => `${name}-${version}.x86_64.rpm`,
	(name, version) => `${name}-${version}-x86_64.pkg.tar.xz`,
];
const packageArtifactSuffixes = [".rpm", ".pkg.tar.xz"];

export async function listPackageArtifacts(root = process.cwd()) {
	const releaseDir = resolve(root, "release");
	let entries = [];
	try {
		entries = await readdir(releaseDir, { withFileTypes: true });
	} catch (error) {
		if (error?.code === "ENOENT") {
			return [];
		}
		throw error;
	}
	return entries
		.filter((entry) => entry.isFile() && packageArtifactSuffixes.some((suffix) => entry.name.endsWith(suffix)))
		.map((entry) => join(releaseDir, entry.name))
		.sort();
}

export async function cleanPackageArtifacts(root = process.cwd()) {
	const artifacts = await listPackageArtifacts(root);
	await Promise.all(artifacts.map((artifact) => rm(artifact, { force: true })));
	return artifacts;
}

export function resolvePackagedPaths(root, packageMetadata) {
	const name = nonEmptyString(packageMetadata?.name);
	const version = nonEmptyString(packageMetadata?.version);
	if (!name) {
		throw new Error("package.json must define a package name.");
	}
	if (!version) {
		throw new Error("package.json must define a version.");
	}
	const installDir = `opt/${nonEmptyString(packageMetadata?.build?.productName) ?? name}`;
	return {
		asarPath: resolve(root, "release/linux-unpacked/resources/app.asar"),
		executablePath: resolve(root, "release/linux-unpacked", name),
		licensePath: resolve(root, "LICENSE"),
		packagePaths: packageArtifactNames.map((artifactName) => resolve(root, "release", artifactName(name, version))),
		requiredPayloadEntries: [
			`${installDir}/${name}`,
			`${installDir}/resources/app.asar`,
			`usr/share/applications/${name}.desktop`,
			`usr/share/icons/hicolor/512x512/apps/${name}.png`,
		],
	};
}

export function requireRendererSecurityPolicy(html, label, failures) {
	const csp = rendererSecurityPolicy(html);
	if (!csp) {
		failures.push(`${label} is missing a Content-Security-Policy meta tag`);
		return;
	}
	const requiredDirectives = [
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
	for (const directive of requiredDirectives) {
		if (!csp.includes(directive)) {
			failures.push(`${label} CSP is missing directive: ${directive}`);
		}
	}
	const scriptDirective = directiveValue(csp, "script-src");
	if (scriptDirective?.includes("'unsafe-inline'") || scriptDirective?.includes("'unsafe-eval'")) {
		failures.push(`${label} CSP allows unsafe script execution`);
	}
	const connectDirective = directiveValue(csp, "connect-src");
	if (connectDirective && allowsDevServerConnection(connectDirective)) {
		failures.push(`${label} CSP allows local dev-server connections`);
	}
}

function rendererSecurityPolicy(html) {
	const meta = html.match(/<meta\b(?=[^>]*http-equiv=["']Content-Security-Policy["'])[^>]*>/iu)?.[0];
	if (!meta) {
		return undefined;
	}
	return meta.match(/\bcontent=(["'])(.*?)\1/iu)?.[2];
}

function directiveValue(csp, directiveName) {
	return csp
		.split(";")
		.map((directive) => directive.trim())
		.find((directive) => directive.startsWith(`${directiveName} `));
}

function allowsDevServerConnection(directive) {
	return /\b(?:https?|wss?):\/\/(?:127\.0\.0\.1|0\.0\.0\.0|localhost|\[::1\])(?::\d+)?(?=$|[\s;])/iu.test(directive);
}

export async function requirePackagedDependencyGraph(appDir, failures) {
	const manifests = [
		{ dir: appDir, packageJsonPath: join(appDir, "package.json") },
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
				if (scopedEntry.isDirectory()) {
					await collectPackageManifest(join(entryPath, scopedEntry.name), manifests);
				}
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

export function requireOnlyExpectedPackages(packagePaths, expectedPackagePaths, failures) {
	const expectedPaths = new Set(expectedPackagePaths.map((path) => resolve(path)));
	const unexpectedPaths = [
		...new Set(packagePaths.map((path) => resolve(path)).filter((path) => !expectedPaths.has(path))),
	].sort((a, b) => a.localeCompare(b));

	for (const path of unexpectedPaths) {
		failures.push(`release contains unexpected package artifact: ${path}`);
	}
}

export function requireAsarEntries(asarList, failures) {
	for (const entry of requiredAsarEntries) {
		if (!asarList.includes(entry)) {
			failures.push(`packaged app.asar is missing ${entry}`);
		}
	}
}

function nonEmptyString(value) {
	return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/** `listing` is the package's file list as `bsdtar -t` prints it, one entry per line. */
export function requirePackagePayload(listing, requiredEntries, label, failures) {
	const entries = new Set(listing.split("\n").map((entry) => entry.replace(/^\.?\//u, "")));
	for (const entry of requiredEntries) {
		if (!entries.has(entry)) {
			failures.push(`${label} is missing ${entry}`);
		}
	}
}

/* v8 ignore start */
async function requireFile(path, label, failures) {
	try {
		const file = await stat(path);
		if (!file.isFile()) {
			failures.push(`${label} is not a file: ${path}`);
		}
		if (file.size <= 0) {
			failures.push(`${label} is empty: ${path}`);
		}
		return file;
	} catch {
		failures.push(`${label} is missing: ${path}`);
		return undefined;
	}
}

function requireGplV3Text(content, label, failures) {
	const requiredMarkers = [
		"GNU GENERAL PUBLIC LICENSE\nVersion 3, 29 June 2007",
		"TERMS AND CONDITIONS",
		"END OF TERMS AND CONDITIONS",
		"How to Apply These Terms to Your New Programs",
	];
	if (content.length < 30_000) {
		failures.push(`${label} does not contain the full GPLv3 text`);
	}
	for (const marker of requiredMarkers) {
		if (!content.includes(marker)) {
			failures.push(`${label} is missing GPLv3 marker: ${marker}`);
		}
	}
}

function commandOutput(command, args) {
	const result = spawnSync(command, args, {
		encoding: "utf8",
		maxBuffer: 16 * 1024 * 1024,
		stdio: ["ignore", "pipe", "pipe"],
		timeout: 120_000,
	});
	if (result.error) {
		throw result.error;
	}
	if (result.status !== 0) {
		throw new Error(result.stderr || result.stdout || `exited with status ${result.status}`);
	}
	return result.stdout;
}

async function verifyPackagedApp(root = process.cwd()) {
	const packagePath = resolve(root, "package.json");
	const packageMetadata = JSON.parse(await readFile(packagePath, "utf8"));
	const { asarPath, licensePath, packagePaths, requiredPayloadEntries } = resolvePackagedPaths(root, packageMetadata);
	const failures = [];

	try {
		requireOnlyExpectedPackages(await listPackageArtifacts(root), packagePaths, failures);
	} catch (error) {
		failures.push(`Unable to inspect release package artifacts: ${error.message}`);
	}

	for (const packagePath of packagePaths) {
		const label = `package ${basename(packagePath)}`;
		if (!(await requireFile(packagePath, label, failures))) {
			continue;
		}
		try {
			requirePackagePayload(commandOutput("bsdtar", ["-tf", packagePath]), requiredPayloadEntries, label, failures);
		} catch (error) {
			failures.push(`Unable to list ${label} contents: ${error.message}`);
		}
	}
	await requireFile(asarPath, "packaged app.asar", failures);
	await requireFile(licensePath, "repository LICENSE", failures);

	try {
		const license = await readFile(licensePath, "utf8");
		requireGplV3Text(license, "repository LICENSE", failures);
	} catch (error) {
		failures.push(`Unable to inspect repository LICENSE: ${error.message}`);
	}

	let asarList = "";
	try {
		asarList = listPackage(asarPath).join("\n");
	} catch (error) {
		failures.push(`Unable to inspect packaged app.asar: ${error.message}`);
	}

	requireAsarEntries(asarList, failures);

	try {
		const extractedAsarDir = await mkdtemp(join(tmpdir(), "bucky-asar-"));
		try {
			extractAll(asarPath, extractedAsarDir);
			const packagedLicense = await readFile(join(extractedAsarDir, "LICENSE"), "utf8");
			requireGplV3Text(packagedLicense, "packaged LICENSE", failures);
			const rendererHtml = await readFile(join(extractedAsarDir, "dist/renderer/index.html"), "utf8");
			requireRendererSecurityPolicy(rendererHtml, "packaged renderer index.html", failures);
			await requirePackagedDependencyGraph(extractedAsarDir, failures);
		} finally {
			await rm(extractedAsarDir, { force: true, recursive: true });
		}
	} catch (error) {
		failures.push(`Unable to inspect packaged app.asar contents: ${error.message}`);
	}

	if (failures.length > 0) {
		throw new Error(failures.join("\n"));
	}

	return { packagePaths };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
	try {
		if (process.argv[2] === "clean") {
			const artifacts = await cleanPackageArtifacts();
			if (artifacts.length > 0) {
				console.log(`Removed ${artifacts.length} stale package artifact${artifacts.length === 1 ? "" : "s"}.`);
			}
		} else if (process.argv[2] === undefined) {
			const { packagePaths } = await verifyPackagedApp();
			console.log(`Verified packaged app.asar and packages:\n${packagePaths.join("\n")}`);
		} else {
			throw new Error("Usage: verify-package.mjs [clean]");
		}
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exit(1);
	}
}
/* v8 ignore stop */
