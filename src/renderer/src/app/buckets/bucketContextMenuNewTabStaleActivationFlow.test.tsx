/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, makeState } from "../../test/appTestHarness.js";
import {
  openBucketContextMenu,
  waitForBucketContextMenuClosed,
} from "./bucketContextMenuFlowTestHelpers.js";
import { renderTwoBucketSidebar } from "./bucketContextMenuNavigationTestHelpers.js";

describe("bucket context menu new-tab stale activation flow", () => {
  installAppTestHooks();

  it("surfaces stale sidebar bucket new-tab opens", async () => {
    const { api, listPrefix } = await renderTwoBucketSidebar();
    const user = userEvent.setup();
    await screen.findByText("example-backups-item.json");
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    vi.mocked(api.updateTab).mockResolvedValueOnce(makeState());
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
      await screen.findByText("Tab activation changed. Select the tab again to load it."),
    ).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
  });
});
