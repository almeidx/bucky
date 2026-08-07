/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { installAppTestHooks, makeState, nextTick } from "../../../test/appTestHarness.js";
import {
  lateStartupPrefixResult,
  startCancelableStartupPrefix,
} from "./objectListPrefixStartupCancellationFlowTestHelpers.js";

describe("object list startup prefix unmount guard", () => {
  installAppTestHooks();

  it("does not update the object page store after unmounting during startup prefix listing", async () => {
    const updateTab = vi.fn<BuckyApi["updateTab"]>(async () => makeState({ loaded: true }));
    const { startupPage } = await startCancelableStartupPrefix({ updateTab });
    const { INITIAL_OBJECT_PAGE_STATE, objectPageStore } =
      await import("../../../state/objectPageStore.js");

    await waitFor(() => expect(objectPageStore.state.loading).toBe(true));

    cleanup();
    expect(objectPageStore.state).toEqual(INITIAL_OBJECT_PAGE_STATE);

    await act(async () => {
      startupPage.resolve(lateStartupPrefixResult("late-after-unmount.txt"));
      await startupPage.promise;
      await nextTick();
    });

    expect(objectPageStore.state).toEqual(INITIAL_OBJECT_PAGE_STATE);
    expect(updateTab).not.toHaveBeenCalled();
  });
});
