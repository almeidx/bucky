/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { deferred, installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";
import {
  createCancelableLoadAllListPrefix,
  startCancelableLoadAll,
} from "./objectListPrefixLoadAllCancellationFlowTestHelpers.js";
import type { ListPrefixResult } from "./objectListPrefixLoadAllFlowTestHelpers.js";

describe("object list prefix load-all cancel rejected flow", () => {
  installAppTestHooks();

  it("keeps load-all cancellation visible when the canceled request rejects", async () => {
    const nextPage = deferred<ListPrefixResult>();
    const listPrefix = createCancelableLoadAllListPrefix(nextPage);
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const { requestId, user } = await startCancelableLoadAll(listPrefix);

    await user.click(await screen.findByLabelText("Cancel load all rows"));

    expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
    expect(await screen.findByText("Canceling load all.")).toBeInTheDocument();

    await act(async () => {
      nextPage.reject(new Error("Provider aborted the load-all request."));
      await nextPage.promise.catch(() => undefined);
    });

    expect(await screen.findByText("Load all canceled after 3 loaded.")).toBeInTheDocument();
    expect(screen.queryByText("Provider aborted the load-all request.")).not.toBeInTheDocument();
  });
});
