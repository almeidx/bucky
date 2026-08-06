import type { CapabilityStatus } from "../../shared/types.js";
import type { ImportDiscovery } from "../importers/importers.js";

export interface MainCapabilityLoaders {
  discoverImportCandidates(): Promise<Pick<ImportDiscovery, "awsReadable" | "rcloneReadable">>;
  isKeyringAvailable(): Promise<boolean>;
  detectDesktopIntegration(): Promise<CapabilityStatus["desktopIntegration"]>;
}

export function createMainCapabilities(
  loaders: MainCapabilityLoaders,
): () => Promise<CapabilityStatus> {
  return () => loadMainCapabilities(loaders);
}

export async function loadMainCapabilities(
  loaders: MainCapabilityLoaders,
): Promise<CapabilityStatus> {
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
            "Secure credential storage is unavailable; explicit consent is required before plaintext credential storage.",
          ]
        : []),
      ...(!imports.awsReadable ? ["AWS CLI import files are unreadable or absent."] : []),
      ...(!imports.rcloneReadable ? ["rclone import file is unreadable or absent."] : []),
    ],
  };
}
