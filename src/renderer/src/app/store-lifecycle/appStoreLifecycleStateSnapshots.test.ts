import { describe, expect, expectTypeOf, it } from "vitest";
import { makeSnapshot, makeState } from "../../test/appTestFixtures.js";
import { createAppStoreStateSnapshotActions } from "./appStoreLifecycleStateSnapshots.js";
import { createSnapshotRecorder } from "./appStoreLifecycleSnapshotTestHelpers.js";
import type { AppStoreStateSnapshotActions } from "./appStoreLifecycleSnapshotTypes.js";

describe("appStoreLifecycleStateSnapshots", () => {
  it("keeps the state snapshot factory contract stable", () => {
    expectTypeOf<
      ReturnType<typeof createAppStoreStateSnapshotActions>
    >().toEqualTypeOf<AppStoreStateSnapshotActions>();
  });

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

  it("does not apply state snapshots before any snapshot is available", () => {
    const recorder = createSnapshotRecorder();
    const actions = createAppStoreStateSnapshotActions(recorder);

    actions.applyLayoutState(makeState({}, { inspectorOpen: false }));
    actions.applyTabState(makeState({ filterText: "after" }));

    expect(recorder.appliedSnapshots).toEqual([]);
  });
});
