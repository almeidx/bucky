/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks } from "../../test/appTestHarness.js";
import { renderTwoBucketSidebar } from "./bucketContextMenuNavigationTestHelpers.js";

describe("bucket context menu navigation flow", () => {
  installAppTestHooks();

  it("opens buckets from the sidebar context menu", async () => {
    const { api, listPrefix } = await renderTwoBucketSidebar();
    const user = userEvent.setup();
    await screen.findByText("example-backups-item.json");
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket logs"), {
      clientX: 96,
      clientY: 220,
    });
    const menu = await screen.findByRole("menu", { name: "Bucket actions for logs" });
    expect(within(menu).getByRole("menuitem", { name: "Open in New Tab" })).toBeInTheDocument();
    await user.click(within(menu).getByRole("menuitem", { name: "Open Bucket" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "logs",
          prefix: "",
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "logs",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("logs-item.json")).toBeInTheDocument();
    expect(screen.queryByRole("menu", { name: /^Bucket actions for /u })).not.toBeInTheDocument();
  });
});
