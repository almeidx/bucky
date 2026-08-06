import { describe, expect, it, vi } from "vitest";
import {
  createMainCapabilities,
  loadMainCapabilities,
  type MainCapabilityLoaders,
} from "./mainCapabilities.js";

describe("main capability status", () => {
  it("combines keyring, import, and desktop integration status", async () => {
    const status = await loadMainCapabilities({
      discoverImportCandidates: vi.fn<MainCapabilityLoaders["discoverImportCandidates"]>(
        async () => ({ awsReadable: true, rcloneReadable: true }),
      ),
      isKeyringAvailable: vi.fn<MainCapabilityLoaders["isKeyringAvailable"]>(async () => true),
      detectDesktopIntegration: vi.fn<MainCapabilityLoaders["detectDesktopIntegration"]>(
        async () => "portal",
      ),
    });

    expect(status).toEqual({
      keyringAvailable: true,
      importAwsReadable: true,
      importRcloneReadable: true,
      desktopIntegration: "portal",
      warnings: [],
    });
  });

  it("reports unavailable optional integrations as warnings", async () => {
    const status = await loadMainCapabilities({
      discoverImportCandidates: vi.fn<MainCapabilityLoaders["discoverImportCandidates"]>(
        async () => ({ awsReadable: false, rcloneReadable: false }),
      ),
      isKeyringAvailable: vi.fn<MainCapabilityLoaders["isKeyringAvailable"]>(async () => false),
      detectDesktopIntegration: vi.fn<MainCapabilityLoaders["detectDesktopIntegration"]>(
        async () => "electron-shell",
      ),
    });

    expect(status).toEqual(
      expect.objectContaining({
        keyringAvailable: false,
        importAwsReadable: false,
        importRcloneReadable: false,
        desktopIntegration: "electron-shell",
      }),
    );
    expect(status.warnings).toEqual([
      "Secure credential storage is unavailable; explicit consent is required before plaintext credential storage.",
      "AWS CLI import files are unreadable or absent.",
      "rclone import file is unreadable or absent.",
    ]);
  });

  it("creates a reusable capability loader", async () => {
    const discoverImportCandidates = vi.fn<MainCapabilityLoaders["discoverImportCandidates"]>(
      async () => ({
        awsReadable: true,
        rcloneReadable: false,
      }),
    );
    const capabilities = createMainCapabilities({
      discoverImportCandidates,
      isKeyringAvailable: vi.fn<MainCapabilityLoaders["isKeyringAvailable"]>(async () => true),
      detectDesktopIntegration: vi.fn<MainCapabilityLoaders["detectDesktopIntegration"]>(
        async () => "xdg-open",
      ),
    });

    await expect(capabilities()).resolves.toEqual(
      expect.objectContaining({
        importAwsReadable: true,
        importRcloneReadable: false,
        desktopIntegration: "xdg-open",
      }),
    );
    expect(discoverImportCandidates).toHaveBeenCalledOnce();
  });
});
