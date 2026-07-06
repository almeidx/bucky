/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  crossBucketHistoryListPrefix,
  discoveryDeniedBucketList,
  exampleForwardHistoryState,
  resetCrossBucketHistoryMocks,
} from "./browserCrossBucketHistoryFlowTestHelpers.js";

describe("browser cross-bucket Forward history flow", () => {
  installAppTestHooks();

  it("keeps forward history usable across buckets when bucket discovery fails", async () => {
    const listBuckets = discoveryDeniedBucketList();
    const listPrefix = crossBucketHistoryListPrefix();
    const { api } = await renderWithMockApi({
      state: exampleForwardHistoryState(),
      api: { listBuckets, listPrefix },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    resetCrossBucketHistoryMocks({ api, listBuckets, listPrefix });

    await user.click(screen.getByLabelText("Forward"));

    await waitFor(() => expect(listBuckets).toHaveBeenCalledWith(connectionId));
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ bucket: "reports", prefix: "archive/" }),
      ),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "reports",
          prefix: "archive/",
          historyBack: [
            expect.objectContaining({
              connectionId,
              bucket: "example-backups",
              prefix: "",
            }),
          ],
          historyForward: [],
        }),
      ),
    );
    const reportsBucket = await screen.findByRole("button", { name: "Open bucket reports" });
    expect(reportsBucket).toHaveAttribute("aria-current", "page");
    expect(within(reportsBucket).getByText("pinned · verified")).toBeInTheDocument();
    expect(screen.queryByText("Bucket discovery denied.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(screen.getByLabelText("Back")).toBeEnabled();
    expect(await screen.findByText("quarter.csv")).toBeInTheDocument();
  });
});
