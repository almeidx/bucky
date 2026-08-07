/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { installAppTestHooks } from "../../../test/appTestHarness.js";
import {
  expectStartupPrefixCanceled,
  expectStartupPrefixCanceling,
  lateStartupPrefixResult,
  startCancelableStartupPrefix,
} from "./objectListPrefixStartupCancellationFlowTestHelpers.js";

describe("object list startup prefix cancel success flow", () => {
  installAppTestHooks();

  it("cancels an in-progress startup prefix listing", async () => {
    const { api, requestId, startupPage, user } = await startCancelableStartupPrefix();

    await user.click(await screen.findByLabelText("Cancel prefix load"));

    expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
    await expectStartupPrefixCanceling();

    await act(async () => {
      startupPage.resolve(lateStartupPrefixResult());
      await startupPage.promise;
    });

    await expectStartupPrefixCanceled();
    expect(screen.queryByText("late.txt")).not.toBeInTheDocument();
  });
});
