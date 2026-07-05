export interface BrowserOverlayCleanupGuardsOptions {
  bucketContextMenuOpen: boolean;
  contextMenuOpen: boolean;
  dialogOpen: boolean;
  paletteOpen: boolean;
  previewOpen: boolean;
  previewPopoverOpen(): boolean;
  previewRequestOpen: boolean;
}

export interface BrowserOverlayCleanupGuards {
  isPreviewOverlayOpen(): boolean;
  shouldIgnoreHistoryMouseNavigation(): boolean;
}

export function createBrowserOverlayCleanupGuards({
  bucketContextMenuOpen,
  contextMenuOpen,
  dialogOpen,
  paletteOpen,
  previewOpen,
  previewPopoverOpen,
  previewRequestOpen,
}: BrowserOverlayCleanupGuardsOptions): BrowserOverlayCleanupGuards {
  function isPreviewOverlayOpen(): boolean {
    return Boolean(previewOpen || previewRequestOpen || previewPopoverOpen());
  }

  function shouldIgnoreHistoryMouseNavigation(): boolean {
    return (
      dialogOpen ||
      paletteOpen ||
      contextMenuOpen ||
      bucketContextMenuOpen ||
      isPreviewOverlayOpen()
    );
  }

  return {
    isPreviewOverlayOpen,
    shouldIgnoreHistoryMouseNavigation,
  };
}
