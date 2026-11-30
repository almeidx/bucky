// Widths, in CSS pixels, at which the shell changes layout. The Electron e2e
// suite imports these from Node, so this module must not import anything.

/** At or below this window width the sidebar becomes an overlay sheet. */
export const APP_SIDEBAR_OVERLAY_MAX_WIDTH = 1100;

/** At or below this toolbar width the workspace toolbar collapses its secondary actions into a menu. */
export const WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH = 880;
