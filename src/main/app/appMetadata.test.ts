import { describe, expect, it, vi } from "vitest";
import type { App } from "electron";
import { APP_NAME, APP_VERSION } from "../../shared/constants.js";
import { configureAppMetadata } from "./appMetadata.js";

describe("app metadata", () => {
  it("configures Electron's native app name and About panel", () => {
    const app = {
      setName: vi.fn<App["setName"]>(),
      setAboutPanelOptions: vi.fn<App["setAboutPanelOptions"]>(),
    };

    configureAppMetadata(app);

    expect(app.setName).toHaveBeenCalledWith(APP_NAME);
    expect(app.setAboutPanelOptions).toHaveBeenCalledWith({
      applicationName: APP_NAME,
      applicationVersion: APP_VERSION,
    });
  });
});
