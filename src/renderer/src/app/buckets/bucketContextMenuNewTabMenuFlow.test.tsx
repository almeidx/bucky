/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { connectionId, installAppTestHooks, tabId } from "../../test/appTestHarness.js";
import {
  openBucketContextMenu,
  waitForBucketContextMenuClosed,
} from "./bucketContextMenuFlowTestHelpers.js";
import { renderTwoBucketSidebar } from "./bucketContextMenuNavigationTestHelpers.js";

describe("bucket context menu new-tab menu flow", () => {
  installAppTestHooks();

  it("opens sidebar buckets in new tabs from the context menu", async () => {
    const { api, listPrefix } = await renderTwoBucketSidebar();
    const user = userEvent.setup();
    await screen.findByText("example-backups-item.json");
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    const menu = await openBucketContextMenu("example-backups");
    await user.click(within(menu).getByRole("menuitem", { name: "Open in New Tab" }));

    await waitFor(() =>
      expect(
        vi
          .mocked(api.updateTab)
          .mock.calls.some(
            ([tab]) =>
              tab.id !== tabId &&
              tab.connectionId === connectionId &&
              tab.bucket === "example-backups" &&
              tab.prefix === "" &&
              tab.selectedKeys.length === 0 &&
              Array.isArray(tab.selectedRowIds) &&
              tab.selectedRowIds.length === 0 &&
              tab.loaded === false,
          ),
      ).toBe(true),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("example-backups-item.json")).toBeInTheDocument();
    await waitForBucketContextMenuClosed();
  });
});
