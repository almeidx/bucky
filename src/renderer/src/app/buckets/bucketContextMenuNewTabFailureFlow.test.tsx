/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks } from "../../test/appTestHarness.js";
import {
  openBucketContextMenu,
  waitForBucketContextMenuClosed,
} from "./bucketContextMenuFlowTestHelpers.js";
import { renderTwoBucketSidebar } from "./bucketContextMenuNavigationTestHelpers.js";

describe("bucket context menu new-tab failure flow", () => {
  installAppTestHooks();

  it("surfaces failed sidebar bucket new-tab opens", async () => {
    const { api, listPrefix } = await renderTwoBucketSidebar();
    const user = userEvent.setup();
    await screen.findByText("example-backups-item.json");
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    const menu = await openBucketContextMenu("logs", { clientX: 96, clientY: 220 });
    await user.click(within(menu).getByRole("menuitem", { name: "Open in New Tab" }));
    await waitForBucketContextMenuClosed();

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: "logs",
          prefix: "",
          loaded: false,
        }),
      ),
    );
    expect(
      await screen.findByText("Open bucket in new tab failed: State store unavailable."),
    ).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
  });
});
