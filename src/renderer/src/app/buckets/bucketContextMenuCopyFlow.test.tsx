/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  openBucketContextMenu,
  waitForBucketContextMenuClosed,
} from "./bucketContextMenuFlowTestHelpers.js";

describe("bucket context menu copy flow", () => {
  installAppTestHooks();

  it("copies bucket names from the sidebar context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    const menu = await openBucketContextMenu();
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Bucket Name" }));

    expect(writeText).toHaveBeenCalledWith("example-backups");
    expect(await screen.findByText("Bucket name copied")).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
    await waitForBucketContextMenuClosed();
  });

  it("copies inactive bucket names from the sidebar context menu", async () => {
    const { api } = await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => [
          {
            name: "example-backups",
            status: "verified" as const,
            manuallyPinned: false,
          },
          {
            name: "logs",
            status: "verified" as const,
            manuallyPinned: false,
          },
        ]),
      },
    });
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();
    const menu = await openBucketContextMenu("logs", {
      clientX: 96,
      clientY: 244,
    });
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Bucket Name" }));

    expect(writeText).toHaveBeenCalledWith("logs");
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    await waitForBucketContextMenuClosed();
  });

  it("surfaces bucket context menu copy failures", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockRejectedValueOnce(new Error("Clipboard denied."));
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    const menu = await openBucketContextMenu();
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Bucket Name" }));

    expect(writeText).toHaveBeenCalledWith("example-backups");
    expect(await screen.findAllByText("Copy bucket name failed: Clipboard denied.")).toHaveLength(
      1,
    );
    expect(api.updateTab).not.toHaveBeenCalled();
    await waitForBucketContextMenuClosed();
  });
});
