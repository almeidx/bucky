import { describe, expect, it, vi } from "vitest";
import { enforceMainWindowMinimumContentSize } from "./windowMinimumContentSize.js";
import { createMainWindowOptions } from "./windowOptions.js";

describe("main window options", () => {
  it("keeps the renderer context isolated with explicit Chromium security defaults", () => {
    const options = createMainWindowOptions("/opt/bucky/preload/index.cjs");

    expect(options).toEqual(
      expect.objectContaining({
        title: "Bucky",
        width: 1360,
        height: 860,
        minWidth: 960,
        minHeight: 640,
        backgroundColor: "#f4f7fb",
      }),
    );
    expect(options.webPreferences).toEqual(
      expect.objectContaining({
        preload: "/opt/bucky/preload/index.cjs",
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false,
      }),
    );
  });

  it("hides only windows explicitly created in background mode", () => {
    const foreground = createMainWindowOptions("/opt/bucky/preload/index.cjs");
    const background = createMainWindowOptions("/opt/bucky/preload/index.cjs", {
      background: true,
    });

    expect(foreground).not.toHaveProperty("show");
    expect(foreground.webPreferences).not.toHaveProperty("backgroundThrottling");
    expect(background).toHaveProperty("show", false);
    expect(background.webPreferences).toHaveProperty("backgroundThrottling", false);
  });

  it.each([
    {
      name: "adds the native frame to the renderer minimum",
      contentSize: [1_360, 832] as const,
      expected: [960, 668] as const,
    },
    {
      name: "does not subtract from the minimum for platform rounding",
      contentSize: [1_361, 861] as const,
      expected: [960, 640] as const,
    },
  ])("$name", ({ contentSize, expected }) => {
    const setMinimumSize = vi.fn<(width: number, height: number) => void>();

    enforceMainWindowMinimumContentSize({
      getContentSize: () => [...contentSize],
      getSize: () => [1_360, 860],
      setMinimumSize,
    });

    expect(setMinimumSize).toHaveBeenCalledWith(...expected);
  });
});
