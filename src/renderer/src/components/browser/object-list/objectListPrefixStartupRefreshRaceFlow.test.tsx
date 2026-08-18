/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState } from "../../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeState,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  prefixResult,
  startupRow,
  type ListPrefixResult,
} from "./objectListPrefixListingFlowTestHelpers.js";

describe("object list startup prefix refresh races", () => {
  installAppTestHooks();

  it("does not surface startup prefix persistence failures after a newer refresh starts", async () => {
    const startupPage = deferred<ListPrefixResult>();
    const refreshPage = deferred<ListPrefixResult>();
    const startupState = deferred<AppState>();
    const initialState = makeState();
    const listPrefix = vi
      .fn<BuckyApi["listPrefix"]>()
      .mockImplementationOnce(() => startupPage.promise)
      .mockImplementationOnce(() => refreshPage.promise);
    const updateTab = vi
      .fn<BuckyApi["updateTab"]>()
      .mockImplementationOnce(() => startupState.promise)
      .mockResolvedValue(initialState);
    await renderWithMockApi({
      appState: initialState,
      api: { listPrefix, updateTab },
    });
    const user = userEvent.setup();

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(1));
    await act(async () => {
      startupPage.resolve(prefixResult([startupRow("startup-visible.txt")]));
      await startupPage.promise;
    });
    await waitFor(() => expect(updateTab).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("startup-visible.txt")).toBeInTheDocument();

    const refreshButton = screen.getByRole("button", { name: "Refresh" });
    expect(refreshButton).toHaveAttribute("aria-disabled", "false");
    expect(refreshButton.querySelector("svg")).toHaveClass("motion-safe:animate-spin");
    await user.click(refreshButton);
    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    await act(async () => {
      startupState.reject(new Error("State store unavailable."));
      await startupState.promise.catch(() => undefined);
    });

    expect(screen.queryByText("Prefix state update failed: State store unavailable.")).toBeNull();
    expect(screen.getByText("Loading prefix.")).toBeInTheDocument();
  });
});
