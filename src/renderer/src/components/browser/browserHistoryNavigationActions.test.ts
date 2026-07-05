import { describe, expect, it, vi } from "vitest";
import {
  createBrowserHistoryNavigationActions,
  type BrowserHistoryNavigationActionsOptions,
  type BrowserHistoryNavigationMouseEvent,
} from "./browserHistoryNavigationActions.js";
import type { BrowserHistoryMouseState } from "./browserHistoryMouseState.js";

describe("browserHistoryNavigationActions", () => {
  it("suppresses native browser history navigation for back and forward mouse buttons", () => {
    const harness = createHarness();
    const backEvent = mouseEvent({ button: 3 });
    const forwardEvent = mouseEvent({ button: 4 });
    const middleEvent = mouseEvent({ button: 1 });

    harness.actions.suppressNativeHistoryNavigation(backEvent);
    harness.actions.suppressNativeHistoryNavigation(forwardEvent);
    harness.actions.suppressNativeHistoryNavigation(middleEvent);

    expect(backEvent.preventDefault).toHaveBeenCalledOnce();
    expect(forwardEvent.preventDefault).toHaveBeenCalledOnce();
    expect(middleEvent.preventDefault).not.toHaveBeenCalled();
  });

  it("ignores non-history mouse buttons without preventing default navigation", () => {
    const harness = createHarness();
    const event = mouseEvent({ button: 1 });

    harness.actions.navigateFromMouseButton(event);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(harness.navigateHistory).not.toHaveBeenCalled();
    expect(harness.state).toEqual({});
  });

  it("prevents default before cleanup gating history mouse navigation", () => {
    const order: string[] = [];
    const harness = createHarness({
      cleanupActions: {
        shouldIgnoreHistoryMouseNavigation: vi.fn<
          BrowserHistoryNavigationActionsOptions["cleanupActions"]["shouldIgnoreHistoryMouseNavigation"]
        >(() => {
          order.push("ignore-check");
          return true;
        }),
      },
    });
    const event = mouseEvent({ button: 3, onPreventDefault: () => order.push("prevent") });

    harness.actions.navigateFromMouseButton(event);

    expect(order).toEqual(["prevent", "ignore-check"]);
    expect(harness.navigateHistory).not.toHaveBeenCalled();
    expect(harness.state).toEqual({});
  });

  it("navigates back and records the first history mouse event", () => {
    const harness = createHarness();
    const event = mouseEvent({ button: 3, timeStamp: 1_000 });

    harness.actions.navigateFromMouseButton(event);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(harness.navigateHistory).toHaveBeenCalledWith("back");
    expect(harness.state).toEqual({ lastEvent: { button: 3, timeStamp: 1_000 } });
  });

  it("navigates forward for the forward history mouse button", () => {
    const harness = createHarness();
    const event = mouseEvent({ button: 4, timeStamp: 1_000 });

    harness.actions.navigateFromMouseButton(event);

    expect(harness.navigateHistory).toHaveBeenCalledWith("forward");
    expect(harness.state).toEqual({ lastEvent: { button: 4, timeStamp: 1_000 } });
  });

  it("suppresses duplicate mouseup and auxclick events from the same button", () => {
    const harness = createHarness();
    const mouseUp = mouseEvent({ button: 3, timeStamp: 1_000 });
    const duplicateAuxClick = mouseEvent({ button: 3, timeStamp: 1_005 });

    harness.actions.navigateFromMouseButton(mouseUp);
    harness.actions.navigateFromMouseButton(duplicateAuxClick);

    expect(mouseUp.preventDefault).toHaveBeenCalledOnce();
    expect(duplicateAuxClick.preventDefault).toHaveBeenCalledOnce();
    expect(harness.navigateHistory).toHaveBeenCalledTimes(1);
    expect(harness.navigateHistory).toHaveBeenCalledWith("back");
    expect(harness.state).toEqual({ lastEvent: { button: 3, timeStamp: 1_000 } });
  });

  it("records a later same-button event outside the duplicate window", () => {
    const harness = createHarness();

    harness.actions.navigateFromMouseButton(mouseEvent({ button: 3, timeStamp: 1_000 }));
    harness.actions.navigateFromMouseButton(mouseEvent({ button: 3, timeStamp: 1_250 }));

    expect(harness.navigateHistory).toHaveBeenCalledTimes(2);
    expect(harness.state).toEqual({ lastEvent: { button: 3, timeStamp: 1_250 } });
  });
});

function createHarness(overrides: Partial<BrowserHistoryNavigationActionsOptions> = {}) {
  let state: BrowserHistoryMouseState = {};
  const navigateHistory = vi.fn<BrowserHistoryNavigationActionsOptions["navigateHistory"]>();
  const actions = createBrowserHistoryNavigationActions({
    cleanupActions: {
      shouldIgnoreHistoryMouseNavigation: vi.fn<
        BrowserHistoryNavigationActionsOptions["cleanupActions"]["shouldIgnoreHistoryMouseNavigation"]
      >(() => false),
    },
    getHistoryMouseState: () => state,
    navigateHistory,
    setHistoryMouseState: (nextState) => {
      state = nextState;
    },
    ...overrides,
  });

  return {
    actions,
    navigateHistory,
    get state() {
      return state;
    },
  };
}

function mouseEvent({
  button,
  onPreventDefault,
  timeStamp = 0,
}: {
  button: number;
  onPreventDefault?: () => void;
  timeStamp?: number;
}): BrowserHistoryNavigationMouseEvent {
  return {
    button,
    timeStamp,
    preventDefault: vi.fn<BrowserHistoryNavigationMouseEvent["preventDefault"]>(() => {
      onPreventDefault?.();
    }),
  };
}
