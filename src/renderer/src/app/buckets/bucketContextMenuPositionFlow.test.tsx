/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import { openBucketContextMenu } from "./bucketContextMenuFlowTestHelpers.js";

describe("bucket context menu positioning flow", () => {
  installAppTestHooks();

  it("uses the positioned menu primitive for zero-coordinate events", async () => {
    await renderWithMockApi();

    const menu = await openBucketContextMenu("example-backups", {
      clientX: 0,
      clientY: 0,
    });

    expect(menu).not.toHaveAttribute("style");
    expect(document.querySelector(".context-menu-positioner")).toBeInTheDocument();
  });
});
