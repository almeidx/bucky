import { describe, expect, it } from "vitest";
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
});
