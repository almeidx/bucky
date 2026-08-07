/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, makeState, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  expectTogglePressed,
  expectTransferDrawerHidden,
  runningTransfer,
} from "./transferDrawerVisibilityFlowTestHelpers.js";

describe("transfer drawer restored visibility flow", () => {
  installAppTestHooks();

  it("restores the transfer drawer collapsed state", async () => {
    const { api } = await renderWithMockApi({
      appState: makeState({}, { transferDrawerOpen: false }),
      transfers: [runningTransfer()],
    });

    await expectTogglePressed(false);
    expectTransferDrawerHidden();
    expect(api.setLayout).not.toHaveBeenCalled();
  });
});
