/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { deferred, installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";
import {
  createCancelableLoadAllListPrefix,
  lateLoadAllPageResult,
  startCancelableLoadAll,
} from "./objectListPrefixLoadAllCancellationFlowTestHelpers.js";
import { type ListPrefixResult } from "./objectListPrefixLoadAllFlowTestHelpers.js";

describe("object list prefix load-all cancel success flow", () => {
  installAppTestHooks();

  it("cancels an in-progress load-all prefix listing", async () => {
    const nextPage = deferred<ListPrefixResult>();
    const listPrefix = createCancelableLoadAllListPrefix(nextPage);
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const { requestId, user } = await startCancelableLoadAll(listPrefix);

    await user.click(await screen.findByLabelText("Cancel load all rows"));

    expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
    expect(await screen.findByText("Canceling load all.")).toBeInTheDocument();

    nextPage.resolve(lateLoadAllPageResult());

    expect(await screen.findByText("Load all canceled after 3 loaded.")).toBeInTheDocument();
    expect(screen.queryByText("d.bin")).not.toBeInTheDocument();
  });
});
