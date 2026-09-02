import type { BrowserWindowConstructorOptions } from "electron";

export function createMainWindowOptions(
  preloadPath: string,
  { background = false }: { background?: boolean } = {},
): BrowserWindowConstructorOptions {
  return {
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: "Bucky",
    backgroundColor: "#f4f7fb",
    ...(background ? { show: false } : {}),
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      // A window that is never shown counts as background, and Chromium would
      // throttle its timers and animation frames.
      ...(background ? { backgroundThrottling: false } : {}),
    },
  };
}
