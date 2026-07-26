export interface AppTransientSurfaceState {
  bucketContextMenuOpen: boolean;
  contextMenuOpen: boolean;
  diagnosticsOpen: boolean;
  dialogOpen: boolean;
  paletteOpen: boolean;
  previewOverlayOpen: boolean;
}

const OPEN_TRANSIENT_SURFACE_SELECTOR = [
  '[data-slot="alert-dialog-content"][data-open]',
  '[data-slot="context-menu-content"][data-open]',
  '[data-slot="dialog-content"][data-open]',
  '[data-slot="dropdown-menu-content"][data-open]',
  '[data-slot="sheet-content"][data-open]',
].join(",");

export function isAppTransientSurfaceOpen({
  bucketContextMenuOpen,
  contextMenuOpen,
  diagnosticsOpen,
  dialogOpen,
  paletteOpen,
  previewOverlayOpen,
}: AppTransientSurfaceState): boolean {
  return (
    bucketContextMenuOpen ||
    contextMenuOpen ||
    diagnosticsOpen ||
    dialogOpen ||
    paletteOpen ||
    previewOverlayOpen
  );
}

export function hasOpenAppTransientSurfaceElement(root: ParentNode | null): boolean {
  return Boolean(root?.querySelector(OPEN_TRANSIENT_SURFACE_SELECTOR));
}
