/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { connectionId, installAppTestHooks, nextTick, tabId } from "../../test/appTestHarness.js";
import { renderTwoBucketSidebar } from "./bucketContextMenuNavigationTestHelpers.js";

describe("bucket context menu new-tab aux-click flow", () => {
  installAppTestHooks();

  it("opens sidebar buckets in new tabs from middle click", async () => {
    const { api, listPrefix } = await renderTwoBucketSidebar();
    await screen.findByText("example-backups-item.json");
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    fireEvent(
      await screen.findByLabelText("Open bucket logs"),
      new MouseEvent("auxclick", { bubbles: true, button: 2 }),
    );
    await nextTick();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(listPrefix).not.toHaveBeenCalled();

    fireEvent(
      await screen.findByLabelText("Open bucket logs"),
      new MouseEvent("auxclick", { bubbles: true, button: 1 }),
    );

    await waitFor(() =>
      expect(
        vi
          .mocked(api.updateTab)
          .mock.calls.some(
            ([tab]) =>
              tab.id !== tabId &&
              tab.connectionId === connectionId &&
              tab.bucket === "logs" &&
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
          bucket: "logs",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("logs-item.json")).toBeInTheDocument();
  });
});
