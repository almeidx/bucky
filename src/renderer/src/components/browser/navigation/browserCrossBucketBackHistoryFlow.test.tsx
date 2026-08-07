/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  crossBucketHistoryListPrefix,
  reportsBackHistoryState,
  resetCrossBucketHistoryMocks,
  successfulReportsBucketDiscovery,
} from "./browserCrossBucketHistoryFlowTestHelpers.js";

describe("browser cross-bucket Back history flow", () => {
  installAppTestHooks();

  it("keeps the bucket sidebar coherent when history navigation crosses buckets", async () => {
    const listBuckets = successfulReportsBucketDiscovery();
    const listPrefix = crossBucketHistoryListPrefix();
    const { api } = await renderWithMockApi({
      state: reportsBackHistoryState(),
      api: { listBuckets, listPrefix },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("quarter.csv")).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    resetCrossBucketHistoryMocks({ api, listBuckets, listPrefix });

    await user.click(screen.getByLabelText("Back"));

    await waitFor(() => expect(listBuckets).toHaveBeenCalledWith(connectionId));
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ bucket: "example-backups", prefix: "" }),
      ),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "example-backups",
          prefix: "",
          historyBack: [],
          historyForward: [
            expect.objectContaining({
              connectionId,
              bucket: "reports",
              prefix: "archive/",
            }),
          ],
        }),
      ),
    );
    const exampleBucket = await screen.findByRole("button", {
      name: "Open bucket example-backups",
    });
    expect(exampleBucket).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Open bucket reports" })).not.toHaveAttribute(
      "aria-current",
    );
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
    expect(screen.getByLabelText("Forward")).toBeEnabled();
    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
  });
});
