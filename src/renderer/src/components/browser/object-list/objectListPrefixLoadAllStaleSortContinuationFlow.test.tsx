/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks } from "../../../test/appTestHarness.js";
import { loadAllObjectRow, loadAllResult } from "./objectListPrefixLoadAllFlowTestHelpers.js";
import {
  renderStaleLoadAllContinuationHarness,
  staleLoadAllContextMessage,
} from "./objectListPrefixLoadAllStaleContinuationFlowTestHelpers.js";

describe("object list prefix load-all stale sort continuation integration", () => {
  installAppTestHooks();

  it("does not apply load-all sorts after active tab changes during listing", async () => {
    const { api, listPrefix, nextPage, switchActiveTab } =
      await renderStaleLoadAllContinuationHarness({
        firstPageRows: [loadAllObjectRow("b.bin", 2), loadAllObjectRow("a.bin", 1)],
      });
    const user = userEvent.setup();

    await screen.findByText("b.bin");
    vi.mocked(api.updateTab).mockClear();
    await user.click(screen.getByRole("button", { name: "Sort by size" }));
    const dialog = await screen.findByRole("dialog", { name: "Load All and Sort dialog" });
    await user.click(within(dialog).getByRole("button", { name: "Load all and sort" }));
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ continuationToken: "page-2" }),
      ),
    );

    await switchActiveTab();
    await act(async () => {
      nextPage.resolve({
        ...loadAllResult({
          rows: [loadAllObjectRow("z-final.bin", 10)],
          loadedCount: 3,
        }),
        statusMessage: "End of prefix.",
      });
      await nextPage.promise;
    });

    expect(await screen.findByText(staleLoadAllContextMessage)).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(screen.queryByText("z-final.bin")).not.toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalledWith(
      expect.objectContaining({
        sort: { column: "size", direction: "asc", complete: true },
      }),
    );
  });
});
