/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { MouseEvent } from "react";
import type { BucketSummary } from "../../../../shared/types.js";
import { createSidebarBucketOpenEventActions } from "./sidebarBucketOpenEventActions.js";
import type { SidebarBucketOpenActions } from "./sidebarBucketOpenActionTypes.js";

interface EventHarness {
  button: number;
  clientX: number;
  clientY: number;
  currentTarget: HTMLElement;
  preventDefault: ReturnType<typeof vi.fn<() => void>>;
  stopPropagation: ReturnType<typeof vi.fn<() => void>>;
}

describe("sidebarBucketOpenEventActions", () => {
  it("always suppresses context-menu events before opening bucket menus", () => {
    const actions = createActionHarness();
    const event = eventHarness({ button: 0, clientX: 120, clientY: 260 });
    const focus = vi.spyOn(event.currentTarget, "focus");
    const eventActions = createSidebarBucketOpenEventActions(actions);

    eventActions.openBucketContextMenu(bucket("logs"), event as unknown as MouseEvent);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(actions.openBucketContextMenu).toHaveBeenCalledWith(bucket("logs"), event);
  });

  it("suppresses aux-click events only when the lower-level action handles them", () => {
    const actions = createActionHarness();
    const unhandled = eventHarness({ button: 0 });
    const handled = eventHarness({ button: 1 });
    vi.mocked(actions.openBucketFromAuxClick).mockReturnValueOnce(false).mockReturnValueOnce(true);
    const eventActions = createSidebarBucketOpenEventActions(actions);

    eventActions.openBucketFromAuxClick("logs", unhandled as unknown as MouseEvent);
    eventActions.openBucketFromAuxClick("logs", handled as unknown as MouseEvent);

    expect(unhandled.preventDefault).not.toHaveBeenCalled();
    expect(unhandled.stopPropagation).not.toHaveBeenCalled();
    expect(handled.preventDefault).toHaveBeenCalledOnce();
    expect(handled.stopPropagation).toHaveBeenCalledOnce();
    expect(actions.openBucketFromAuxClick).toHaveBeenNthCalledWith(1, "logs", unhandled);
    expect(actions.openBucketFromAuxClick).toHaveBeenNthCalledWith(2, "logs", handled);
  });
});

function createActionHarness(): SidebarBucketOpenActions {
  return {
    openBucketContextMenu: vi.fn<SidebarBucketOpenActions["openBucketContextMenu"]>(),
    openBucketFromAuxClick: vi.fn<SidebarBucketOpenActions["openBucketFromAuxClick"]>(),
    openBucketInNewTab: vi.fn<SidebarBucketOpenActions["openBucketInNewTab"]>(),
  };
}

function eventHarness(
  patch: Partial<{
    button: number;
    clientX: number;
    clientY: number;
  }> = {},
): EventHarness {
  return {
    button: 0,
    clientX: 0,
    clientY: 0,
    currentTarget: document.createElement("button"),
    preventDefault: vi.fn<() => void>(),
    stopPropagation: vi.fn<() => void>(),
    ...patch,
  };
}

function bucket(name: string): BucketSummary {
  return {
    manuallyPinned: false,
    name,
    status: "verified",
  };
}
