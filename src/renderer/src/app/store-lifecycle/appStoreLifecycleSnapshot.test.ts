import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { rendererSnapshotStore, resetRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../test/appTestFixtures.js";
import {
  createAppStoreSnapshotActions,
  type AppStoreSnapshotActionOptions,
} from "./appStoreLifecycleSnapshot.js";
import type { AppStoreSnapshotActions } from "./appStoreLifecycleTypes.js";

describe("appStoreLifecycleSnapshot", () => {
  afterEach(() => {
    resetRendererSnapshot();
  });

  it("keeps the public createAppStoreSnapshotActions contract stable", () => {
    expectTypeOf<
      Parameters<typeof createAppStoreSnapshotActions>[0]
    >().toEqualTypeOf<AppStoreSnapshotActionOptions>();
    expectTypeOf<
      ReturnType<typeof createAppStoreSnapshotActions>
    >().toEqualTypeOf<AppStoreSnapshotActions>();
  });

  it("composes config and state actions against the same latest snapshot ref", () => {
    const initial = makeSnapshot(makeState({ filterText: "before" }));
    const actions = createAppStoreSnapshotActions({
      rendererSnapshotMountedRef: { current: true },
      snapshot: initial,
      snapshotRef: { current: undefined },
    });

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

  it("prevents all composed mutators from writing after unmount", () => {
    const initial = makeSnapshot(makeState());
    const snapshotRef = { current: undefined };
    const actions = createAppStoreSnapshotActions({
      rendererSnapshotMountedRef: { current: false },
      snapshot: initial,
      snapshotRef,
    });

    actions.applySnapshot(makeSnapshot(makeState({ prefix: "next/" })));
    actions.applyLayoutState(makeState({}, { inspectorOpen: false }));
    actions.applyConfigSnapshot({
      ...initial,
      config: { ...initial.config, rowSoftCeiling: 5000 },
    });

    expect(snapshotRef.current).toBeUndefined();
    expect(rendererSnapshotStore.state.snapshot).toBeUndefined();
  });
});
