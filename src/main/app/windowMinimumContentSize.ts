import type { BrowserWindow } from "electron";

export const MAIN_WINDOW_MINIMUM_CONTENT_SIZE = { height: 640, width: 960 } as const;

type MinimumContentSizeWindow = Pick<
  BrowserWindow,
  "getContentSize" | "getSize" | "setMinimumSize"
>;

export function enforceMainWindowMinimumContentSize(window: MinimumContentSizeWindow): void {
  const [windowWidth = 0, windowHeight = 0] = window.getSize();
  const [contentWidth = windowWidth, contentHeight = windowHeight] = window.getContentSize();
  const frameWidth = Math.max(0, windowWidth - contentWidth);
  const frameHeight = Math.max(0, windowHeight - contentHeight);
  window.setMinimumSize(
    MAIN_WINDOW_MINIMUM_CONTENT_SIZE.width + frameWidth,
    MAIN_WINDOW_MINIMUM_CONTENT_SIZE.height + frameHeight,
  );
}
