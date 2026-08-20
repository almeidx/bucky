import { describe, expect, it } from "vitest";
import { createBrowserOverlayCleanupGuards } from "./browserCleanupActions.js";

describe("browserOverlayCleanupGuards", () => {
  it("detects preview overlays from preview state, request state, or injected popover state", () => {
    expect(createGuards({ previewOpen: () => true }).isPreviewOverlayOpen()).toBe(true);
    expect(createGuards({ previewRequestOpen: () => true }).isPreviewOverlayOpen()).toBe(true);
    expect(createGuards({ previewPopoverOpen: () => true }).isPreviewOverlayOpen()).toBe(true);
    expect(createGuards().isPreviewOverlayOpen()).toBe(false);
  });

  it("suppresses history mouse navigation for active overlays and menus", () => {
    expect(createGuards({ dialogOpen: () => true }).shouldIgnoreHistoryMouseNavigation()).toBe(
      true,
    );
    expect(createGuards({ paletteOpen: () => true }).shouldIgnoreHistoryMouseNavigation()).toBe(
      true,
    );
    expect(createGuards({ contextMenuOpen: () => true }).shouldIgnoreHistoryMouseNavigation()).toBe(
      true,
    );
    expect(
      createGuards({ bucketContextMenuOpen: () => true }).shouldIgnoreHistoryMouseNavigation(),
    ).toBe(true);
    expect(
      createGuards({ previewPopoverOpen: () => true }).shouldIgnoreHistoryMouseNavigation(),
    ).toBe(true);
    expect(createGuards().shouldIgnoreHistoryMouseNavigation()).toBe(false);
  });
});

function createGuards(
  options: Partial<Parameters<typeof createBrowserOverlayCleanupGuards>[0]> = {},
) {
  return createBrowserOverlayCleanupGuards({
    bucketContextMenuOpen: options.bucketContextMenuOpen ?? (() => false),
    contextMenuOpen: options.contextMenuOpen ?? (() => false),
    dialogOpen: options.dialogOpen ?? (() => false),
    paletteOpen: options.paletteOpen ?? (() => false),
    previewOpen: options.previewOpen ?? (() => false),
    previewPopoverOpen: options.previewPopoverOpen ?? (() => false),
    previewRequestOpen: options.previewRequestOpen ?? (() => false),
  });
}
