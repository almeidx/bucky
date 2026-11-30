import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { AppPaths } from "../main/app/paths.js";
import { appPathsAt } from "../main/storage/tempAppPathsTestHarness.js";

export const required = [
	"BUCKY_TEST_S3_ENDPOINT",
	"BUCKY_TEST_S3_ACCESS_KEY",
	"BUCKY_TEST_S3_SECRET_KEY",
	"BUCKY_TEST_S3_BUCKET",
];
export const tlsRequired = [...required, "BUCKY_TEST_S3_CUSTOM_CA_BUNDLE"];

export function reportIntegrationSkip(suite: string, names: string[]): boolean {
	const missing = names.filter((name) => !process.env[name]);
	if (missing.length > 0) {
		console.warn(`[integration] skipping "${suite}": missing ${missing.join(", ")}`);
	}
	return missing.length > 0;
}

export async function createIntegrationPaths(root: string): Promise<AppPaths> {
	const paths: AppPaths = { ...appPathsAt(root), logDir: join(root, "logs"), tempDir: join(root, "tmp") };
	await mkdir(paths.logDir, { recursive: true });
	await mkdir(paths.tempDir, { recursive: true });
	return paths;
}
