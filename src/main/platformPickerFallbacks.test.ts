import { dbusMock } from "./platformTestHarnessDbus.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  electronMock,
  portalIntrospectionScript,
  withCommandScripts,
} from "./platformTestHarness.js";

describe("platform picker portal fallbacks", () => {
  const originalPath = process.env.PATH;
  const originalPortalTimeout = process.env.BUCKY_PORTAL_RESPONSE_TIMEOUT_MS;

  beforeEach(() => {
    vi.clearAllMocks();
    dbusMock.reset();
  });

  afterEach(() => {
    vi.useRealTimers();
    process.env.PATH = originalPath;
    if (originalPortalTimeout === undefined) {
      delete process.env.BUCKY_PORTAL_RESPONSE_TIMEOUT_MS;
    } else {
      process.env.BUCKY_PORTAL_RESPONSE_TIMEOUT_MS = originalPortalTimeout;
    }
  });

  it("falls back to Electron pickers when a portal picker request fails", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.failNextCall();
      electronMock.showOpenDialog.mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      });
      const { chooseDirectory } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");

      expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
        defaultPath: "/tmp",
        properties: ["openDirectory", "createDirectory"],
      });
    });
  });

  it("falls back to Electron save pickers when a portal save request fails", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.failNextCall();
      electronMock.showSaveDialog.mockResolvedValueOnce({
        canceled: false,
        filePath: "/tmp/downloads/report.txt",
      });
      const { chooseSavePath } = await import("./platform.js");

      await expect(chooseSavePath("/tmp/report.txt")).resolves.toBe("/tmp/downloads/report.txt");

      expect(electronMock.showSaveDialog).toHaveBeenCalledWith({ defaultPath: "/tmp/report.txt" });
    });
  });

  it("falls back to Electron pickers when the portal request reports an error", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.failNextRequest();
      electronMock.showOpenDialog.mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      });
      const { chooseDirectory } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");

      expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
        defaultPath: "/tmp",
        properties: ["openDirectory", "createDirectory"],
      });
    });
  });

  it("falls back to Electron pickers when the portal request reports an Error object", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.failNextRequestWithError();
      electronMock.showSaveDialog.mockResolvedValueOnce({
        canceled: false,
        filePath: "/tmp/downloads/report.txt",
      });
      const { chooseSavePath } = await import("./platform.js");

      await expect(chooseSavePath("/tmp/report.txt")).resolves.toBe("/tmp/downloads/report.txt");

      expect(electronMock.showSaveDialog).toHaveBeenCalledWith({ defaultPath: "/tmp/report.txt" });
    });
  });

  it("falls back to Electron pickers when the portal request times out", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      process.env.BUCKY_PORTAL_RESPONSE_TIMEOUT_MS = "1";
      dbusMock.suppressNextResponseOnce();
      electronMock.showOpenDialog.mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      });
      const { chooseDirectory } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");
      expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
        defaultPath: "/tmp",
        properties: ["openDirectory", "createDirectory"],
      });
    });
  });

  it("falls back to Electron pickers when the portal returns a malformed request handle", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.returnMalformedHandleOnce();
      electronMock.showOpenDialog.mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      });
      const { chooseDirectory } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");

      expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
        defaultPath: "/tmp",
        properties: ["openDirectory", "createDirectory"],
      });
    });
  });
});
