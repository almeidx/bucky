/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks } from "../../../test/appTestHarness.js";
import {
  confirmLoadAllRows,
  loadAllObjectRow,
  openLoadAllRowsDialog,
} from "./objectListPrefixLoadAllFlowTestHelpers.js";
import {
  renderStaleLoadAllContinuationHarness,
  staleLoadAllContextMessage,
} from "./objectListPrefixLoadAllStaleContinuationFlowTestHelpers.js";

describe("object list prefix load-all stale failure continuation integration", () => {
  installAppTestHooks();

  it("does not surface load-all failures after active tab changes during listing", async () => {
    const { listPrefix, nextPage, switchActiveTab } = await renderStaleLoadAllContinuationHarness({
      firstPageRows: [loadAllObjectRow("a.bin", 1)],
    });
    const user = userEvent.setup();

    await screen.findByText("a.bin");
    await confirmLoadAllRows(user, await openLoadAllRowsDialog(user));
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ continuationToken: "page-2" }),
      ),
    );

    await switchActiveTab();
    await act(async () => {
      nextPage.reject(new Error("Late load-all failure."));
      await nextPage.promise.catch(() => undefined);
    });

    expect(await screen.findByText(staleLoadAllContextMessage)).toBeInTheDocument();
    expect(screen.queryByText("Late load-all failure.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });
});
