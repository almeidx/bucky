import { describe, expect, it, vi } from "vitest";
import type { CapabilityStatus } from "../../shared/types.js";
import { createCapabilityCache } from "./capabilityCache.js";
import {
  createMainCapabilities,
  loadMainCapabilities,
  type MainCapabilityLoaders,
} from "./mainCapabilities.js";

const availableCapabilities: CapabilityStatus = {
  keyringAvailable: true,
  importAwsReadable: true,
  importRcloneReadable: true,
  desktopIntegration: "portal",
  warnings: [],
};

const fallbackCapabilities: CapabilityStatus = {
  keyringAvailable: false,
  importAwsReadable: false,
  importRcloneReadable: false,
  desktopIntegration: "electron-shell",
  warnings: ["Optional integrations are unavailable."],
};

function makeLoaders(probe: {
  awsReadable: boolean;
  rcloneReadable: boolean;
  keyringAvailable: boolean;
  desktopIntegration: CapabilityStatus["desktopIntegration"];
}): MainCapabilityLoaders {
  return {
    discoverImportCandidates: vi.fn<MainCapabilityLoaders["discoverImportCandidates"]>(
      async () => ({
        awsReadable: probe.awsReadable,
        rcloneReadable: probe.rcloneReadable,
      }),
    ),
    isKeyringAvailable: vi.fn<MainCapabilityLoaders["isKeyringAvailable"]>(
      async () => probe.keyringAvailable,
    ),
    detectDesktopIntegration: vi.fn<MainCapabilityLoaders["detectDesktopIntegration"]>(
      async () => probe.desktopIntegration,
    ),
  };
}

describe("capability cache", () => {
  it("caches a resolved capability status", async () => {
    const load = vi.fn<() => Promise<CapabilityStatus>>(async () => availableCapabilities);
    const cache = createCapabilityCache(load);

    await expect(cache.get()).resolves.toBe(availableCapabilities);
    await expect(cache.get()).resolves.toBe(availableCapabilities);

    expect(load).toHaveBeenCalledOnce();
  });

  it("shares an in-flight load between concurrent reads", async () => {
    let resolveLoad: ((status: CapabilityStatus) => void) | undefined;
    const load = vi.fn<() => Promise<CapabilityStatus>>(
      () =>
        new Promise<CapabilityStatus>((resolve) => {
          resolveLoad = resolve;
        }),
    );
    const cache = createCapabilityCache(load);

    const first = cache.get();
    const second = cache.get();

    expect(load).toHaveBeenCalledOnce();
    expect(second).toBe(first);
    resolveLoad?.(availableCapabilities);
    await expect(first).resolves.toBe(availableCapabilities);
  });

  it("replaces the cached status on refresh", async () => {
    const load = vi
      .fn<() => Promise<CapabilityStatus>>()
      .mockResolvedValueOnce(availableCapabilities)
      .mockResolvedValueOnce(fallbackCapabilities);
    const cache = createCapabilityCache(load);

    await expect(cache.get()).resolves.toBe(availableCapabilities);
    await expect(cache.refresh()).resolves.toBe(fallbackCapabilities);
    await expect(cache.get()).resolves.toBe(fallbackCapabilities);

    expect(load).toHaveBeenCalledTimes(2);
  });

  it("retries after a rejected load", async () => {
    const error = new Error("probe failed");
    const load = vi
      .fn<() => Promise<CapabilityStatus>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(availableCapabilities);
    const cache = createCapabilityCache(load);

    await expect(cache.get()).rejects.toBe(error);
    await expect(cache.get()).resolves.toBe(availableCapabilities);

    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("main capability status", () => {
  it.each([
    {
      name: "combines keyring, import, and desktop integration status",
      probe: {
        awsReadable: true,
        rcloneReadable: true,
        keyringAvailable: true,
        desktopIntegration: "portal" as const,
      },
      expected: availableCapabilities,
    },
    {
      name: "reports unavailable optional integrations as warnings",
      probe: {
        awsReadable: false,
        rcloneReadable: false,
        keyringAvailable: false,
        desktopIntegration: "electron-shell" as const,
      },
      expected: {
        keyringAvailable: false,
        importAwsReadable: false,
        importRcloneReadable: false,
        desktopIntegration: "electron-shell",
        warnings: [
          "Secure credential storage is unavailable; explicit consent is required before plaintext credential storage.",
          "AWS CLI import files are unreadable or absent.",
          "rclone import file is unreadable or absent.",
        ],
      },
    },
  ])("$name", async ({ probe, expected }) => {
    await expect(loadMainCapabilities(makeLoaders(probe))).resolves.toEqual(expected);
  });

  it("creates a reusable capability loader", async () => {
    const loaders = makeLoaders({
      awsReadable: true,
      rcloneReadable: false,
      keyringAvailable: true,
      desktopIntegration: "xdg-open",
    });
    const capabilities = createMainCapabilities(loaders);

    await expect(capabilities()).resolves.toEqual(
      expect.objectContaining({
        importAwsReadable: true,
        importRcloneReadable: false,
        desktopIntegration: "xdg-open",
      }),
    );
    expect(loaders.discoverImportCandidates).toHaveBeenCalledOnce();
  });
});
