/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { createEvent, fireEvent, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  openBucketContextMenu,
  waitForBucketContextMenuClosed,
} from "./bucketContextMenuFlowTestHelpers.js";

describe("bucket context menu dismissal flow", () => {
  installAppTestHooks();

  it("closes bucket context menus with Escape and suppresses nested native menus", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    const menu = await openBucketContextMenu();
    const nestedContextMenu = createEvent.contextMenu(menu);
    fireEvent(menu, nestedContextMenu);
    expect(nestedContextMenu.defaultPrevented).toBe(true);

    fireEvent.keyDown(window, { key: "Enter" });
    expect(screen.getByRole("menu", { name: /^Bucket actions for /u })).toBeInTheDocument();

    await user.keyboard("{Escape}");

    await waitForBucketContextMenuClosed();
  });
});
