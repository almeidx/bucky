import type { AppState } from "../../../../shared/types.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";

export type LayoutState = AppState["layout"];

export function inspectorLayoutPatch(
  layout: LayoutState | undefined,
  inspectorOpen: boolean,
): LayoutState | undefined {
  if (!layout || layout.inspectorOpen === inspectorOpen) {
    return undefined;
  }
  return {
    ...layout,
    inspectorOpen,
  };
}

export function diagnosticsLayoutPatch(
  layout: LayoutState | undefined,
  diagnosticsOpen: boolean,
): LayoutState | undefined {
  return !layout || layout.diagnosticsOpen === diagnosticsOpen
    ? undefined
    : { ...layout, diagnosticsOpen };
}

export function toggledTransferDrawerLayout(
  layout: LayoutState | undefined,
): LayoutState | undefined {
  return layout
    ? {
        ...layout,
        transferDrawerOpen: !layout.transferDrawerOpen,
      }
    : undefined;
}

export function inspectorLayoutFailureStatus(error: unknown): string {
  return `Inspector layout update failed: ${userActionErrorMessage(error)}`;
}

export function diagnosticsLayoutFailureStatus(diagnosticsOpen: boolean, error: unknown): string {
  return `${diagnosticsOpen ? "Open" : "Close"} diagnostics failed: ${userActionErrorMessage(error)}`;
}

export function transferDrawerLayoutFailureStatus(error: unknown): string {
  return `Transfer drawer layout update failed: ${userActionErrorMessage(error)}`;
}
