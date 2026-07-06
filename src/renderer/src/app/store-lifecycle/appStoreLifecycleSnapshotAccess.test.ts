import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import type { RendererSnapshot } from "../../../../shared/types.js";
import { rendererSnapshotStore, resetRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../test/appTestFixtures.js";
import { createAppStoreSnapshotAccess } from "./appStoreLifecycleSnapshotAccess.js";
import type {
  AppStoreSnapshotAccess,
  AppStoreSnapshotActionOptions,
} from "./appStoreLifecycleSnapshotTypes.js";
import type { MutableValueRef } from "./appStoreLifecycleTypes.js";

describe("appStoreLifecycleSnapshotAccess", () => {
  afterEach(() => {
    resetRendererSnapshot();
  });

  it("keeps the access factory contract stable", () => {
    expectTypeOf<
      ReturnType<typeof createAppStoreSnapshotAccess>
    >().toEqualTypeOf<AppStoreSnapshotAccess>();
  });

  it("reads the constructor snapshot until a ref snapshot is available", () => {
    const initial = makeSnapshot(makeState({ prefix: "initial/" }));
    const next = makeSnapshot(makeState({ prefix: "next/" }));
    const harness = createHarness({ snapshot: initial });

    expect(harness.actions.latestSnapshot()).toBe(initial);
    expect(harness.actions.latestActiveTab()?.prefix).toBe("initial/");

    harness.snapshotRef.current = next;

    expect(harness.actions.latestSnapshot()).toBe(next);
    expect(harness.actions.latestActiveTab()?.prefix).toBe("next/");
  });

  it("applies snapshots to the local ref and TanStack store while mounted", () => {
    const next = makeSnapshot(makeState({ prefix: "next/" }));
    const harness = createHarness();

    harness.actions.applySnapshot(next);

    expect(harness.snapshotRef.current).toBe(next);
    expect(rendererSnapshotStore.state.snapshot).toBe(next);
  });

  it("ignores snapshot application after unmount", () => {
    const next = makeSnapshot(makeState({ prefix: "next/" }));
    const harness = createHarness({ mounted: false });

    harness.actions.applySnapshot(next);

    expect(harness.snapshotRef.current).toBeUndefined();
    expect(rendererSnapshotStore.state.snapshot).toBeUndefined();
    expect(harness.actions.isRendererSnapshotMounted()).toBe(false);
  });

  it("returns undefined for latest active tab without a matching active tab", () => {
    const snapshot = makeSnapshot({
      ...makeState(),
      activeTabId: "missing-tab" as ReturnType<typeof makeState>["activeTabId"],
    });
    const harness = createHarness({ snapshot });

    expect(harness.actions.latestActiveTab()).toBeUndefined();
  });
});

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
  const actions = createAppStoreSnapshotAccess({
    rendererSnapshotMountedRef,
    snapshot: options.snapshot,
    snapshotRef,
  } satisfies AppStoreSnapshotActionOptions);

  return {
    actions,
    snapshotRef,
  };
}
