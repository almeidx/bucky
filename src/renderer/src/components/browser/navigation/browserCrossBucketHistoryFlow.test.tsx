/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { connectionId, installAppTestHooks } from "../../../test/appTestHarness.js";
import {
  discoveryDeniedBucketList,
  exampleForwardHistoryState,
  renderCrossBucketHistoryAt,
  reportsBackHistoryState,
  successfulReportsBucketDiscovery,
} from "./browserCrossBucketHistoryFlowTestHelpers.js";

describe("browser cross-bucket history flow", () => {
  installAppTestHooks();

  it("keeps the bucket sidebar coherent when history navigation crosses buckets", async () => {
    const { api, listBuckets, listPrefix, user } = await renderCrossBucketHistoryAt(
      reportsBackHistoryState(),
      successfulReportsBucketDiscovery(),
      "quarter.csv",
    );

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

  it("keeps forward history usable across buckets when bucket discovery fails", async () => {
    const { api, listBuckets, listPrefix, user } = await renderCrossBucketHistoryAt(
      exampleForwardHistoryState(),
      discoveryDeniedBucketList(),
      "manifest.json",
    );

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
    expect(within(reportsBucket).getByText("pinned")).toBeInTheDocument();
    expect(screen.queryByText("Bucket discovery denied.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(screen.getByLabelText("Back")).toBeEnabled();
    expect(await screen.findByText("quarter.csv")).toBeInTheDocument();
  });
});
