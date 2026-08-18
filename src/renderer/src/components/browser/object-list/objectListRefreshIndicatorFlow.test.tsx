/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { deferred, installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";
import {
  prefixResult,
  startupRow,
  type ListPrefixResult,
} from "./objectListPrefixListingFlowTestHelpers.js";

describe("object list refresh indicator flow", () => {
  installAppTestHooks();

  it("tracks repeated manual refreshes from pending to completion without duplicate dispatches", async () => {
    const firstRefresh = deferred<ListPrefixResult>();
    const secondRefresh = deferred<ListPrefixResult>();
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.listPrefix)
      .mockImplementationOnce(() => firstRefresh.promise)
      .mockImplementationOnce(() => secondRefresh.promise);

    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(api.listPrefix).toHaveBeenCalledTimes(1));
    const refreshButton = screen.getByRole("button", { name: "Refresh" });
    expectRefreshButtonState(refreshButton, { disabled: true, spinning: true });

    await user.click(refreshButton);
    expect(api.listPrefix).toHaveBeenCalledTimes(1);

    await act(async () => {
      firstRefresh.resolve(prefixResult([startupRow("first-refresh.txt")]));
      await firstRefresh.promise;
    });

    expect(await screen.findByText("first-refresh.txt")).toBeInTheDocument();
    expectRefreshButtonState(screen.getByRole("button", { name: "Refresh" }), {
      disabled: false,
      spinning: false,
    });

    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(api.listPrefix).toHaveBeenCalledTimes(2));
    expectRefreshButtonState(screen.getByRole("button", { name: "Refresh" }), {
      disabled: true,
      spinning: true,
    });

    await act(async () => {
      secondRefresh.resolve(prefixResult([startupRow("second-refresh.txt")]));
      await secondRefresh.promise;
    });

    expect(await screen.findByText("second-refresh.txt")).toBeInTheDocument();
    expectRefreshButtonState(screen.getByRole("button", { name: "Refresh" }), {
      disabled: false,
      spinning: false,
    });
  });
});

function expectRefreshButtonState(
  button: HTMLElement,
  state: { disabled: boolean; spinning: boolean },
): void {
  expect(button).toHaveAttribute("aria-disabled", String(state.disabled));
  expect(button.querySelector("svg")?.classList.contains("motion-safe:animate-spin")).toBe(
    state.spinning,
  );
}
