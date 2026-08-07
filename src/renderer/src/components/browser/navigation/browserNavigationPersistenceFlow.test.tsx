/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../../test/appTestHarness.js";
import {
  parentNavigationListPrefix,
  parentNavigationState,
} from "./browserNavigationFlowTestHelpers.js";

describe("browser parent navigation persistence flow", () => {
  installAppTestHooks();

  it("surfaces toolbar Up persistence failures without loading the parent prefix", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const listPrefix = parentNavigationListPrefix();
    const state = parentNavigationState();
    const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });
    const user = userEvent.setup();
    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({ prefix: "configs/database/" }),
      ),
    );
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByLabelText("Up"));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            prefix: "configs/",
            sort: undefined,
            selectedKeys: [],
          }),
        ),
      );
      expect(
        screen.getAllByText("Navigation update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/database/");
      expect(listPrefix).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
