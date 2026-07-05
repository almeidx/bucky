import { describe, expect, it } from "vitest";
import {
  browserHistoryMouseDirection,
  type BrowserHistoryMouseState,
  recordBrowserHistoryMouseEvent,
  shouldPreventNativeBrowserHistoryNavigation,
} from "./browserHistoryMouseState.js";

describe("browserHistoryMouseState", () => {
  it("classifies browser history mouse buttons", () => {
    expect(browserHistoryMouseDirection(3)).toBe("back");
    expect(browserHistoryMouseDirection(4)).toBe("forward");
    expect(browserHistoryMouseDirection(1)).toBeUndefined();

    expect(shouldPreventNativeBrowserHistoryNavigation(3)).toBe(true);
    expect(shouldPreventNativeBrowserHistoryNavigation(4)).toBe(true);
    expect(shouldPreventNativeBrowserHistoryNavigation(1)).toBe(false);
  });

  it("records a first event and suppresses same-button duplicates within the window", () => {
    const state: BrowserHistoryMouseState = {};
    const first = recordBrowserHistoryMouseEvent(state, { button: 3, timeStamp: 1_000 });
    const duplicate = recordBrowserHistoryMouseEvent(first.state, { button: 3, timeStamp: 1_005 });

    expect(first).toEqual({
      duplicate: false,
      state: { lastEvent: { button: 3, timeStamp: 1_000 } },
    });
    expect(duplicate).toEqual({ duplicate: true, state: first.state });
  });

  it("records same-button events outside the duplicate window", () => {
    const first = recordBrowserHistoryMouseEvent({}, { button: 3, timeStamp: 1_000 });
    const next = recordBrowserHistoryMouseEvent(first.state, { button: 3, timeStamp: 1_250 });

    expect(next).toEqual({
      duplicate: false,
      state: { lastEvent: { button: 3, timeStamp: 1_250 } },
    });
  });

  it("records different history buttons inside the duplicate window", () => {
    const first = recordBrowserHistoryMouseEvent({}, { button: 3, timeStamp: 1_000 });
    const next = recordBrowserHistoryMouseEvent(first.state, { button: 4, timeStamp: 1_005 });

    expect(next).toEqual({
      duplicate: false,
      state: { lastEvent: { button: 4, timeStamp: 1_005 } },
    });
  });
});
