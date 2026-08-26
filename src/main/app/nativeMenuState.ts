import type { NativeMenuState } from "../../shared/types.js";
import { isRecord } from "../../shared/guards.js";

export const INITIAL_NATIVE_MENU_STATE: NativeMenuState = {
  ready: false,
  activeConnection: false,
  activeTab: false,
  bucketOpen: false,
  importAvailable: false,
  loadedRowCount: 0,
  selectedRowCount: 0,
  objectContextFocused: false,
  transientSurfaceOpen: false,
  canGoBack: false,
  canGoForward: false,
  canGoUp: false,
  inspectorOpen: false,
  transferDrawerOpen: false,
  diagnosticsOpen: false,
  downloadPending: false,
};

const BOOLEAN_KEYS = [
  "ready",
  "activeConnection",
  "activeTab",
  "bucketOpen",
  "importAvailable",
  "objectContextFocused",
  "transientSurfaceOpen",
  "canGoBack",
  "canGoForward",
  "canGoUp",
  "inspectorOpen",
  "transferDrawerOpen",
  "diagnosticsOpen",
  "downloadPending",
] as const satisfies readonly (keyof NativeMenuState)[];

export function parseNativeMenuState(value: unknown): NativeMenuState | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  for (const key of BOOLEAN_KEYS) {
    if (typeof value[key] !== "boolean") {
      return undefined;
    }
  }
  if (!isCount(value.loadedRowCount) || !isCount(value.selectedRowCount)) {
    return undefined;
  }
  return value as unknown as NativeMenuState;
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}
