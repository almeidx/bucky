import { describe, expect, expectTypeOf, it } from "vitest";
import { makeSnapshot, makeState } from "../../test/appTestFixtures.js";
import { createAppStoreConfigSnapshotActions } from "./appStoreLifecycleConfigSnapshots.js";
import {
  createSnapshotRecorder,
  snapshotWithConfig,
} from "./appStoreLifecycleSnapshotTestHelpers.js";
import type { AppStoreConfigSnapshotActions } from "./appStoreLifecycleSnapshotTypes.js";

describe("appStoreLifecycleConfigSnapshots", () => {
  it("keeps the config snapshot factory contract stable", () => {
    expectTypeOf<
      ReturnType<typeof createAppStoreConfigSnapshotActions>
    >().toEqualTypeOf<AppStoreConfigSnapshotActions>();
  });

  it("replaces full config snapshots while preserving latest non-config snapshot data", () => {
    const initial = snapshotWithConfig({ rowSoftCeiling: 1000, verboseLogging: false });
    const incoming = snapshotWithConfig({ rowSoftCeiling: 5000, verboseLogging: true });
    const recorder = createSnapshotRecorder(initial);
    const actions = createAppStoreConfigSnapshotActions(recorder);

    actions.applyConfigSnapshot(incoming);

    expect(recorder.appliedSnapshots).toEqual([{ ...initial, config: incoming.config }]);
  });

  it("merges targeted config snapshots without replacing unrelated config fields", () => {
    const initial = snapshotWithConfig({
      alwaysAskDownloadDirectory: false,
      defaultDownloadDirectory: "/tmp/current",
      rowSoftCeiling: 1000,
      verboseLogging: false,
    });
    const incoming = snapshotWithConfig({
      alwaysAskDownloadDirectory: true,
      defaultDownloadDirectory: "/tmp/next",
      rowSoftCeiling: 5000,
      verboseLogging: true,
    });
    const recorder = createSnapshotRecorder(initial);
    const actions = createAppStoreConfigSnapshotActions(recorder);

    actions.applyRowSoftCeilingSnapshot(incoming);
    expect(recorder.appliedSnapshots.at(-1)?.config).toEqual({
      ...initial.config,
      rowSoftCeiling: 5000,
    });

    actions.applyVerboseLoggingSnapshot(incoming);
    expect(recorder.appliedSnapshots.at(-1)?.config).toEqual({
      ...initial.config,
      rowSoftCeiling: 5000,
      verboseLogging: true,
    });

    actions.applyDownloadPreferencesSnapshot(incoming);
    expect(recorder.appliedSnapshots.at(-1)?.config).toEqual({
      ...initial.config,
      alwaysAskDownloadDirectory: true,
      defaultDownloadDirectory: "/tmp/next",
      rowSoftCeiling: 5000,
      verboseLogging: true,
    });
  });

  it("removes the default download directory when incoming preferences clear it", () => {
    const initial = snapshotWithConfig({
      alwaysAskDownloadDirectory: false,
      defaultDownloadDirectory: "/tmp/current",
    });
    const incoming = makeSnapshot(makeState());
    const recorder = createSnapshotRecorder(initial);
    const actions = createAppStoreConfigSnapshotActions(recorder);

    actions.applyDownloadPreferencesSnapshot(incoming);

    const expectedConfig = { ...initial.config };
    delete expectedConfig.defaultDownloadDirectory;
    expect(recorder.appliedSnapshots.at(-1)?.config).toEqual({
      ...expectedConfig,
      alwaysAskDownloadDirectory: incoming.config.alwaysAskDownloadDirectory,
    });
  });

  it("does not apply config snapshots before any snapshot is available", () => {
    const recorder = createSnapshotRecorder();
    const actions = createAppStoreConfigSnapshotActions(recorder);

    actions.applyConfigSnapshot(snapshotWithConfig({ rowSoftCeiling: 5000 }));
    actions.applyRowSoftCeilingSnapshot(snapshotWithConfig({ rowSoftCeiling: 5000 }));
    actions.applyVerboseLoggingSnapshot(snapshotWithConfig({ verboseLogging: true }));

    expect(recorder.appliedSnapshots).toEqual([]);
  });
});
