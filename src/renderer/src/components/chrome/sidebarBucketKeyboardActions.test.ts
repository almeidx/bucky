/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { KeyboardEvent } from "react";
import { openSidebarBucketContextMenuFromKeyboard } from "./sidebarBucketKeyboardActions.js";

describe("sidebar bucket keyboard actions", () => {
  it.each([
    ["ContextMenu", false],
    ["F10", true],
  ])("dispatches a positioned context menu for %s", (key, shiftKey) => {
    const button = document.createElement("button");
    button.getBoundingClientRect = () => ({ left: 80, top: 120, height: 40 }) as DOMRect;
    const dispatchEvent = vi.spyOn(button, "dispatchEvent");
    const event = {
      currentTarget: button,
      key,
      preventDefault: vi.fn<() => void>(),
      shiftKey,
      stopPropagation: vi.fn<() => void>(),
    } as unknown as KeyboardEvent<HTMLButtonElement>;

    expect(openSidebarBucketContextMenuFromKeyboard(event)).toBe(true);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    expect(dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        button: 0,
        clientX: 104,
        clientY: 140,
        type: "contextmenu",
      }),
    );
  });

  it("leaves unrelated keys alone", () => {
    const event = {
      currentTarget: document.createElement("button"),
      key: "F10",
      preventDefault: vi.fn<() => void>(),
      shiftKey: false,
      stopPropagation: vi.fn<() => void>(),
    } as unknown as KeyboardEvent<HTMLButtonElement>;

    expect(openSidebarBucketContextMenuFromKeyboard(event)).toBe(false);
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(event.stopPropagation).not.toHaveBeenCalled();
  });
});
