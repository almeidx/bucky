import { afterEach, describe, expect, it } from "vitest";
import type { RendererSnapshot } from "../../../../shared/types.js";
import { rendererSnapshotStore, resetRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../test/appTestFixtures.js";
import { createAppStoreConfigSnapshotActions } from "./appStoreLifecycleConfigSnapshots.js";
import { createAppStoreSnapshotActions } from "./appStoreLifecycleSnapshot.js";
import { createAppStoreSnapshotAccess } from "./appStoreLifecycleSnapshotAccess.js";
import {
  createSnapshotRecorder,
  snapshotWithConfig,
} from "./appStoreLifecycleSnapshotTestHelpers.js";
import type { AppStoreSnapshotActionOptions } from "./appStoreLifecycleSnapshotTypes.js";
import { createAppStoreStateSnapshotActions } from "./appStoreLifecycleStateSnapshots.js";
import type { MutableValueRef } from "./appStoreLifecycleTypes.js";

type SnapshotRecorder = ReturnType<typeof createSnapshotRecorder>;

function createHarness(
  options: {
    mounted?: boolean;
    snapshot?: RendererSnapshot;
    snapshotRef?: RendererSnapshot;
  } = {},
) {
  const rendererSnapshotMountedRef: MutableValueRef<boolean> = {
    current: options.mounted ?? true,
  };
  const snapshotRef: MutableValueRef<RendererSnapshot | undefined> = {
    current: options.snapshotRef,
  };

  return {
    options: {
      rendererSnapshotMountedRef,
      snapshot: options.snapshot,
      snapshotRef,
    } satisfies AppStoreSnapshotActionOptions,
    snapshotRef,
  };
}

describe("appStoreLifecycleSnapshot", () => {
  afterEach(() => {
    resetRendererSnapshot();
  });

  describe("snapshot access", () => {
    it("reads the constructor snapshot until a ref snapshot is available", () => {
      const initial = makeSnapshot(makeState({ prefix: "initial/" }));
      const next = makeSnapshot(makeState({ prefix: "next/" }));
      const harness = createHarness({ snapshot: initial });
      const actions = createAppStoreSnapshotAccess(harness.options);

      expect(actions.latestSnapshot()).toBe(initial);
      expect(actions.latestActiveTab()?.prefix).toBe("initial/");

      harness.snapshotRef.current = next;

      expect(actions.latestSnapshot()).toBe(next);
      expect(actions.latestActiveTab()?.prefix).toBe("next/");
    });

    it("applies snapshots to the local ref and TanStack store while mounted", () => {
      const next = makeSnapshot(makeState({ prefix: "next/" }));
      const harness = createHarness();
      const actions = createAppStoreSnapshotAccess(harness.options);

      actions.applySnapshot(next);

      expect(harness.snapshotRef.current).toBe(next);
      expect(rendererSnapshotStore.state.snapshot).toBe(next);
    });

    it("ignores snapshot application after unmount", () => {
      const next = makeSnapshot(makeState({ prefix: "next/" }));
      const harness = createHarness({ mounted: false });
      const actions = createAppStoreSnapshotAccess(harness.options);

      actions.applySnapshot(next);

      expect(harness.snapshotRef.current).toBeUndefined();
      expect(rendererSnapshotStore.state.snapshot).toBeUndefined();
      expect(actions.isRendererSnapshotMounted()).toBe(false);
    });

    it("returns undefined for latest active tab without a matching active tab", () => {
      const snapshot = makeSnapshot({
        ...makeState(),
        activeTabId: "missing-tab" as ReturnType<typeof makeState>["activeTabId"],
      });
      const harness = createHarness({ snapshot });
      const actions = createAppStoreSnapshotAccess(harness.options);

      expect(actions.latestActiveTab()).toBeUndefined();
    });
  });

  describe("config snapshot merging", () => {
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
  });

  describe("state snapshot application", () => {
    it("applies only layout state from the latest snapshot", () => {
      const initial = makeSnapshot(makeState({ filterText: "before" }));
      const nextState = makeState({ filterText: "after" }, { inspectorOpen: false });
      const recorder = createSnapshotRecorder(initial);
      const actions = createAppStoreStateSnapshotActions(recorder);

      actions.applyLayoutState(nextState);

      expect(recorder.appliedSnapshots).toEqual([
        {
          ...initial,
          state: {
            ...initial.state,
            layout: nextState.layout,
          },
        },
      ]);
    });

    it("applies full tab state from the latest snapshot", () => {
      const initial = makeSnapshot(makeState({ filterText: "before" }));
      const nextState = makeState({ filterText: "after" }, { inspectorOpen: false });
      const recorder = createSnapshotRecorder(initial);
      const actions = createAppStoreStateSnapshotActions(recorder);

      actions.applyTabState(nextState);

      expect(recorder.appliedSnapshots).toEqual([{ ...initial, state: nextState }]);
    });
  });

  describe("write guards", () => {
    it.each([
      {
        apply(recorder: SnapshotRecorder) {
          const actions = createAppStoreConfigSnapshotActions(recorder);
          actions.applyConfigSnapshot(snapshotWithConfig({ rowSoftCeiling: 5000 }));
          actions.applyRowSoftCeilingSnapshot(snapshotWithConfig({ rowSoftCeiling: 5000 }));
          actions.applyVerboseLoggingSnapshot(snapshotWithConfig({ verboseLogging: true }));
        },
        kind: "config",
      },
      {
        apply(recorder: SnapshotRecorder) {
          const actions = createAppStoreStateSnapshotActions(recorder);
          actions.applyLayoutState(makeState({}, { inspectorOpen: false }));
          actions.applyTabState(makeState({ filterText: "after" }));
        },
        kind: "state",
      },
    ])("does not apply $kind snapshots before any snapshot is available", ({ apply }) => {
      const recorder = createSnapshotRecorder();

      apply(recorder);

      expect(recorder.appliedSnapshots).toEqual([]);
    });

    it("prevents all composed mutators from writing after unmount", () => {
      const initial = makeSnapshot(makeState());
      const harness = createHarness({ mounted: false, snapshot: initial });
      const actions = createAppStoreSnapshotActions(harness.options);

      actions.applySnapshot(makeSnapshot(makeState({ prefix: "next/" })));
      actions.applyLayoutState(makeState({}, { inspectorOpen: false }));
      actions.applyConfigSnapshot({
        ...initial,
        config: { ...initial.config, rowSoftCeiling: 5000 },
      });

      expect(harness.snapshotRef.current).toBeUndefined();
      expect(rendererSnapshotStore.state.snapshot).toBeUndefined();
    });
  });

  it("composes config and state actions against the same latest snapshot ref", () => {
    const initial = makeSnapshot(makeState({ filterText: "before" }));
    const harness = createHarness({ snapshot: initial });
    const actions = createAppStoreSnapshotActions(harness.options);

    actions.applyRowSoftCeilingSnapshot({
      ...initial,
      config: { ...initial.config, rowSoftCeiling: 5000 },
    });
    actions.applyVerboseLoggingSnapshot({
      ...initial,
      config: { ...initial.config, verboseLogging: true },
    });
    actions.applyLayoutState(makeState({ filterText: "ignored" }, { inspectorOpen: false }));

    expect(actions.latestSnapshot()).toEqual({
      ...initial,
      config: {
        ...initial.config,
        rowSoftCeiling: 5000,
        verboseLogging: true,
      },
      state: {
        ...initial.state,
        layout: {
          ...initial.state.layout,
          inspectorOpen: false,
        },
      },
    });
  });
});
