/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  expectTogglePressed,
  expectTransferDrawerHidden,
  expectTransferDrawerVisible,
  runningTransfer,
  toggleTransfersButtonName,
} from "./transferDrawerVisibilityFlowTestHelpers.js";

describe("transfer drawer toolbar visibility flow", () => {
  installAppTestHooks();

  it("toggles the transfer drawer from the toolbar and drawer header", async () => {
    const { api } = await renderWithMockApi({ transfers: [runningTransfer()] });
    const user = userEvent.setup();

    await expectTransferDrawerVisible();
    await expectTogglePressed(true);

    await user.click(screen.getByRole("button", { name: toggleTransfersButtonName }));

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ transferDrawerOpen: false }),
      ),
    );
    await waitFor(expectTransferDrawerHidden);
    await expectTogglePressed(false);

    await user.click(screen.getByRole("button", { name: toggleTransfersButtonName }));

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ transferDrawerOpen: true }),
      ),
    );
    await expectTransferDrawerVisible();
    await expectTogglePressed(true);

    await user.click(screen.getByRole("button", { name: "Hide transfers" }));

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ transferDrawerOpen: false }),
      ),
    );
    await waitFor(expectTransferDrawerHidden);
    await expectTogglePressed(false);
  });

  it("returns keyboard focus to the toolbar transfer toggle after hiding the drawer", async () => {
    await renderWithMockApi({ transfers: [runningTransfer()] });
    const user = userEvent.setup();

    await expectTransferDrawerVisible();
    const hideTransfers = screen.getByRole("button", { name: "Hide transfers" });
    hideTransfers.focus();
    await user.keyboard("{Enter}");

    await waitFor(expectTransferDrawerHidden);
    expect(screen.getByRole("button", { name: toggleTransfersButtonName })).toHaveFocus();
  });

  it("does not move focus to the toolbar transfer toggle after a pointer hide", async () => {
    await renderWithMockApi({ transfers: [runningTransfer()] });
    const user = userEvent.setup();

    await expectTransferDrawerVisible();
    await user.click(screen.getByRole("button", { name: "Hide transfers" }));

    await waitFor(expectTransferDrawerHidden);
    expect(screen.getByRole("button", { name: toggleTransfersButtonName })).not.toHaveFocus();
  });
});
