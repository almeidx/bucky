import type { CapabilityStatus } from "../../shared/types.js";
import type { ImportDiscovery } from "../importers/importers.js";

interface CapabilityCache {
	get: () => Promise<CapabilityStatus>;
	refresh: () => Promise<CapabilityStatus>;
}

export function createCapabilityCache(load: () => Promise<CapabilityStatus>): CapabilityCache {
	let pending: Promise<CapabilityStatus> | undefined;
	const start = (): Promise<CapabilityStatus> => {
		const next = load();
		pending = next;
		next.catch(() => {
			if (pending === next) {
				pending = undefined;
			}
		});
		return next;
	};
	return {
		get: () => pending ?? start(),
		refresh: () => start(),
	};
}

export interface MainCapabilityLoaders {
	discoverImportCandidates: () => Promise<Pick<ImportDiscovery, "awsReadable" | "rcloneReadable">>;
	isKeyringAvailable: () => Promise<boolean>;
	detectDesktopIntegration: () => Promise<CapabilityStatus["desktopIntegration"]>;
}

export async function loadMainCapabilities(loaders: MainCapabilityLoaders): Promise<CapabilityStatus> {
	const imports = await loaders.discoverImportCandidates();
	const keyringAvailable = await loaders.isKeyringAvailable();
	const desktopIntegration = await loaders.detectDesktopIntegration();
	return {
		keyringAvailable,
		importAwsReadable: imports.awsReadable,
		importRcloneReadable: imports.rcloneReadable,
		desktopIntegration,
		warnings: [
			...(!keyringAvailable
				? [
						{
							kind: "secret-storage" as const,
							message:
								"Secure credential storage is unavailable; explicit consent is required before plaintext credential storage.",
						},
					]
				: []),
			...(!imports.awsReadable
				? [{ kind: "import-source" as const, message: "AWS CLI import files are unreadable or absent." }]
				: []),
			...(!imports.rcloneReadable
				? [{ kind: "import-source" as const, message: "rclone import file is unreadable or absent." }]
				: []),
		],
	};
}
