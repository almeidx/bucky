/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { installAppTestHooks } from "../../../test/appTestHarness.js";
import {
  expectStartupPrefixCanceled,
  expectStartupPrefixCanceling,
  startCancelableStartupPrefix,
} from "./objectListPrefixStartupCancellationFlowTestHelpers.js";

describe("object list startup prefix cancel rejected flow", () => {
  installAppTestHooks();

  it("keeps startup prefix cancellation visible when the canceled request rejects", async () => {
    const { api, requestId, startupPage, user } = await startCancelableStartupPrefix();

    await user.click(await screen.findByLabelText("Cancel prefix load"));

    expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
    await expectStartupPrefixCanceling();

    await act(async () => {
      startupPage.reject(new Error("Provider aborted the request."));
      await startupPage.promise.catch(() => undefined);
    });

    await expectStartupPrefixCanceled();
    expect(screen.queryByText("Refresh to load.")).not.toBeInTheDocument();
    expect(screen.queryByText("Provider aborted the request.")).not.toBeInTheDocument();
  });
});
