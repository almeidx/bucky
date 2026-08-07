/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { installAppTestHooks } from "../../../test/appTestHarness.js";
import {
  expectFirstPageStillPending,
  startCancelableNextPage,
} from "./objectListNextPageCancellationFlowTestHelpers.js";

describe("object list next-page cancel rejected flow", () => {
  installAppTestHooks();

  it("keeps next-page cancellation visible when the canceled request rejects", async () => {
    const { api, nextPage, requestId, user } = await startCancelableNextPage();

    await user.click(await screen.findByLabelText("Cancel next page load"));

    expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
    expect(await screen.findByText("Canceling next page load.")).toBeInTheDocument();

    await act(async () => {
      nextPage.reject(new Error("Provider aborted the continuation request."));
      await nextPage.promise.catch(() => undefined);
    });

    expect(await screen.findByText("Next page load canceled.")).toBeInTheDocument();
    expectFirstPageStillPending();
    expect(
      screen.queryByText("Provider aborted the continuation request."),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Cancel next page load")).not.toBeInTheDocument();
  });
});
