import { describe, expect, it, vi } from "vitest";
import type { CapabilityStatus } from "../../shared/types.js";
import { createCapabilityCache } from "./capabilityCache.js";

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
