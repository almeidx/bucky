import { cleanup, renderHook } from "@testing-library/react";
import { vi } from "vitest";
import { resetCommandPalette } from "../../state/commandPaletteStore.js";
import { closeContextMenus } from "../../state/contextMenuStore.js";
import { resetObjectDetails } from "../../state/objectDetailsStore.js";
import { resetObjectListFocus } from "../../state/objectListFocusStore.js";
import { resetRequestLifecycle } from "../../state/requestLifecycleStore.js";
import { useBrowserRequestController } from "./useBrowserRequestController.js";

export type ControllerOptions = Parameters<typeof useBrowserRequestController>[0];

export function resetControllerStores(): void {
  cleanup();
  closeContextMenus();
  resetCommandPalette();
  resetObjectDetails();
  resetRequestLifecycle();
  resetObjectListFocus();
}

export function renderController(overrides: Partial<ControllerOptions> = {}) {
  return renderHook((options: ControllerOptions) => useBrowserRequestController(options), {
    initialProps: { ...defaultOptions(), ...overrides },
  });
}

export function defaultOptions(): ControllerOptions {
  return {
    closeContextMenus: vi.fn<() => void>(),
    dialogOpen: () => false,
    setInspector: vi.fn<ControllerOptions["setInspector"]>(),
    setPreview: vi.fn<ControllerOptions["setPreview"]>(),
  };
}
