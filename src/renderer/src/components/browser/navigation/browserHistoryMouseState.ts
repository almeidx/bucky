import { historyMouseDirection } from "../../../state/browseTabNavigationHelpers.js";

export type BrowserHistoryMouseDirection = "back" | "forward";

const HISTORY_MOUSE_DUPLICATE_WINDOW_MS = 250;

export interface BrowserHistoryMouseEventSnapshot {
  button: number;
  timeStamp: number;
}

export interface BrowserHistoryMouseState {
  lastEvent?: BrowserHistoryMouseEventSnapshot;
}

export interface BrowserHistoryMouseRecordResult {
  duplicate: boolean;
  state: BrowserHistoryMouseState;
}

export function browserHistoryMouseDirection(
  button: number,
): BrowserHistoryMouseDirection | undefined {
  return historyMouseDirection(button);
}

export function shouldPreventNativeBrowserHistoryNavigation(button: number): boolean {
  return browserHistoryMouseDirection(button) !== undefined;
}

export function recordBrowserHistoryMouseEvent(
  state: BrowserHistoryMouseState,
  event: BrowserHistoryMouseEventSnapshot,
  duplicateWindowMs = HISTORY_MOUSE_DUPLICATE_WINDOW_MS,
): BrowserHistoryMouseRecordResult {
  if (isDuplicateBrowserHistoryMouseEvent(state.lastEvent, event, duplicateWindowMs)) {
    return { duplicate: true, state };
  }
  return {
    duplicate: false,
    state: {
      lastEvent: {
        button: event.button,
        timeStamp: event.timeStamp,
      },
    },
  };
}

function isDuplicateBrowserHistoryMouseEvent(
  lastEvent: BrowserHistoryMouseEventSnapshot | undefined,
  event: BrowserHistoryMouseEventSnapshot,
  duplicateWindowMs: number,
): boolean {
  return (
    lastEvent?.button === event.button &&
    Math.abs(event.timeStamp - lastEvent.timeStamp) < duplicateWindowMs
  );
}
