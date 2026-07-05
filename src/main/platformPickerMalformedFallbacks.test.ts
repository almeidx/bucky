import { dbusMock } from "./platformTestHarnessDbus.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  electronMock,
  portalIntrospectionScript,
  withCommandScripts,
} from "./platformTestHarness.js";

describe("platform picker malformed portal fallbacks", () => {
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

  it("falls back to Electron pickers when portal responses omit selected URIs", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.queueResponse([]);
      dbusMock.queueResponse([]);
      electronMock.showOpenDialog.mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      });
      electronMock.showSaveDialog.mockResolvedValueOnce({
        canceled: false,
        filePath: "/tmp/downloads/report.txt",
      });
      const { chooseDirectory, chooseSavePath } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");
      await expect(chooseSavePath("/tmp/report.txt")).resolves.toBe("/tmp/downloads/report.txt");

      expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
        defaultPath: "/tmp",
        properties: ["openDirectory", "createDirectory"],
      });
      expect(electronMock.showSaveDialog).toHaveBeenCalledWith({ defaultPath: "/tmp/report.txt" });
    });
  });

  it("falls back to Electron pickers when portal responses contain malformed URIs", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.queueResponse(["not-a-file-uri"]);
      dbusMock.queueResponse(["https://example.test/report.txt"]);
      electronMock.showOpenDialog.mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      });
      electronMock.showSaveDialog.mockResolvedValueOnce({
        canceled: false,
        filePath: "/tmp/downloads/report.txt",
      });
      const { chooseDirectory, chooseSavePath } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");
      await expect(chooseSavePath("/tmp/report.txt")).resolves.toBe("/tmp/downloads/report.txt");

      expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
        defaultPath: "/tmp",
        properties: ["openDirectory", "createDirectory"],
      });
      expect(electronMock.showSaveDialog).toHaveBeenCalledWith({ defaultPath: "/tmp/report.txt" });
    });
  });

  it("falls back to Electron pickers when portal URI results have malformed shapes", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.queueResponse("not-an-array");
      dbusMock.queueResponse([123]);
      electronMock.showOpenDialog.mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      });
      electronMock.showSaveDialog.mockResolvedValueOnce({
        canceled: false,
        filePath: "/tmp/downloads/report.txt",
      });
      const { chooseDirectory, chooseSavePath } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");
      await expect(chooseSavePath("/tmp/report.txt")).resolves.toBe("/tmp/downloads/report.txt");

      expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
        defaultPath: "/tmp",
        properties: ["openDirectory", "createDirectory"],
      });
      expect(electronMock.showSaveDialog).toHaveBeenCalledWith({ defaultPath: "/tmp/report.txt" });
    });
  });
});
