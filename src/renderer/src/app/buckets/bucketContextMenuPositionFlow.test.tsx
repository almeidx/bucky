/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import { openBucketContextMenu } from "./bucketContextMenuFlowTestHelpers.js";

describe("bucket context menu positioning flow", () => {
  installAppTestHooks();

  it("positions bucket context menus away from zero-coordinate events", async () => {
    await renderWithMockApi();

    const menu = await openBucketContextMenu("example-backups", {
      clientX: 0,
      clientY: 0,
    });

    expect(menu).toHaveStyle({ left: "24px", top: "24px" });
  });
});
