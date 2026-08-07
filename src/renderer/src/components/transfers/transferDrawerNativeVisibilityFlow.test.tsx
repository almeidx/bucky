/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  emitNativeMenuCommand,
  installAppTestHooks,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  expectTogglePressed,
  expectTransferDrawerHidden,
  expectTransferDrawerVisible,
  runningTransfer,
} from "./transferDrawerVisibilityFlowTestHelpers.js";

describe("transfer drawer native visibility flow", () => {
  installAppTestHooks();

  it("toggles the transfer drawer from the View menu", async () => {
    const { api } = await renderWithMockApi({ transfers: [runningTransfer()] });
    await expectTransferDrawerVisible();
    await expectTogglePressed(true);

    await emitNativeMenuCommand(api, "toggle-transfers");

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ transferDrawerOpen: false }),
      ),
    );
    await waitFor(expectTransferDrawerHidden);
    await expectTogglePressed(false);

    await emitNativeMenuCommand(api, "toggle-transfers");

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ transferDrawerOpen: true }),
      ),
    );
    await expectTransferDrawerVisible();
    await expectTogglePressed(true);
  });
});
