/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { installAppTestHooks } from "../../../test/appTestHarness.js";
import {
  expectFirstPageStillPending,
  lateNextPageResult,
  startCancelableNextPage,
} from "./objectListNextPageCancellationFlowTestHelpers.js";

describe("object list next-page cancel success flow", () => {
  installAppTestHooks();

  it("cancels an in-progress next-page prefetch without appending late rows", async () => {
    const { api, nextPage, requestId, user } = await startCancelableNextPage();

    await user.click(await screen.findByLabelText("Cancel next page load"));

    expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
    expect(await screen.findByText("Canceling next page load.")).toBeInTheDocument();

    nextPage.resolve(lateNextPageResult());

    expect(await screen.findByText("Next page load canceled.")).toBeInTheDocument();
    expectFirstPageStillPending();
    expect(screen.queryByLabelText("Cancel next page load")).not.toBeInTheDocument();
  });
});
