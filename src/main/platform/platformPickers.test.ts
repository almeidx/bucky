import { dbusMock } from "./platformTestHarnessDbus.js";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  electronMock,
  expectPortalBytePath,
  fsMock,
  portalCallOptions,
  portalIntrospectionScript,
  withCommands,
  withCommandScripts,
} from "./platformTestHarness.js";

type PickerKind = "directory" | "save";

const originalPath = process.env.PATH;
const originalPortalTimeout = process.env.BUCKY_PORTAL_RESPONSE_TIMEOUT_MS;

const directoryDialogOptions = {
  defaultPath: "/tmp",
  properties: ["openDirectory", "createDirectory"],
};
const saveDialogOptions = { defaultPath: "/tmp/report.txt" };

const pickedDirectory = "/tmp/downloads";
const pickedSavePath = "/tmp/downloads/report.txt";

async function expectElectronPickerFallbacks(pickers: readonly PickerKind[]): Promise<void> {
  electronMock.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [pickedDirectory] });
  electronMock.showSaveDialog.mockResolvedValue({ canceled: false, filePath: pickedSavePath });
  const { chooseDirectory, chooseSavePath } = await import("./platform.js");

  const picked: (string | undefined)[] = [];
  for (const picker of pickers) {
    picked.push(
      picker === "directory"
        ? await chooseDirectory("/tmp")
        : await chooseSavePath("/tmp/report.txt"),
    );
  }

  expect(picked).toEqual(
    pickers.map((picker) => (picker === "directory" ? pickedDirectory : pickedSavePath)),
  );
  expect(electronMock.showOpenDialog.mock.calls).toEqual(
    pickers.filter((picker) => picker === "directory").map(() => [directoryDialogOptions]),
  );
  expect(electronMock.showSaveDialog.mock.calls).toEqual(
    pickers.filter((picker) => picker === "save").map(() => [saveDialogOptions]),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  dbusMock.reset();
  fsMock.directoryPaths.clear();
  fsMock.lstatFailPaths.clear();
  fsMock.statFailPaths.clear();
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

describe("platform portal pickers", () => {
  it("uses the desktop portal for directory and save pickers when FileChooser is available", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.queueResponse([pathToFileURL("/tmp/downloads").href]);
      dbusMock.queueResponse([pathToFileURL("/tmp/downloads/report.txt").href]);
      const { chooseDirectory, chooseSavePath } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");
      await expect(chooseSavePath("/tmp/report.txt")).resolves.toBe("/tmp/downloads/report.txt");

      expect(dbusMock.calls.map((call) => call.method)).toEqual([
        "FileChooser.OpenFile",
        "FileChooser.SaveFile",
      ]);
      const directoryOptions = portalCallOptions(0);
      expect(directoryOptions.modal).toMatchObject({ signature: "b", value: true });
      expect(directoryOptions.directory).toMatchObject({ signature: "b", value: true });
      expectPortalBytePath(directoryOptions.current_folder, "/tmp");
      const saveOptions = portalCallOptions(1);
      expect(saveOptions.modal).toMatchObject({ signature: "b", value: true });
      expectPortalBytePath(saveOptions.current_folder, "/tmp");
      expect(saveOptions.current_name).toMatchObject({
        signature: "s",
        value: "report.txt",
      });
      expect(electronMock.showOpenDialog).not.toHaveBeenCalled();
      expect(electronMock.showSaveDialog).not.toHaveBeenCalled();
    });
  });

  it("uses the desktop portal save picker without default path options", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.queueResponse([pathToFileURL("/tmp/downloads/report.txt").href]);
      const { chooseSavePath } = await import("./platform.js");

      await expect(chooseSavePath()).resolves.toBe("/tmp/downloads/report.txt");

      const saveOptions = portalCallOptions(0);
      expect(saveOptions.modal).toMatchObject({ signature: "b", value: true });
      expect(saveOptions.current_folder).toBeUndefined();
      expect(saveOptions.current_name).toBeUndefined();
      expect(electronMock.showSaveDialog).not.toHaveBeenCalled();
    });
  });

  it("keeps a relative save suggestion as a name without sending a current folder", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.queueResponse([pathToFileURL("/tmp/downloads/manifest.json").href]);
      const { chooseSavePath } = await import("./platform.js");

      await expect(chooseSavePath("manifest.json")).resolves.toBe("/tmp/downloads/manifest.json");

      const saveOptions = portalCallOptions(0);
      expect(saveOptions.current_folder).toBeUndefined();
      expect(saveOptions.current_name).toMatchObject({
        signature: "s",
        value: "manifest.json",
      });
      expect(electronMock.showSaveDialog).not.toHaveBeenCalled();
    });
  });

  it("accepts portal request handles wrapped in DBus tuples", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.returnArrayHandleOnce();
      dbusMock.queueResponse([pathToFileURL("/tmp/downloads").href]);
      const { chooseDirectory } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");

      expect(electronMock.showOpenDialog).not.toHaveBeenCalled();
    });
  });

  it("does not fall back to Electron when the portal picker is canceled", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.queueResponse([], 1);
      dbusMock.queueResponse([], 1);
      const { chooseDirectory, chooseSavePath } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBeUndefined();
      await expect(chooseSavePath("/tmp/report.txt")).resolves.toBeUndefined();

      expect(electronMock.showOpenDialog).not.toHaveBeenCalled();
      expect(electronMock.showSaveDialog).not.toHaveBeenCalled();
    });
  });
});

describe("platform portal picker fallbacks", () => {
  const fallbackCases: {
    inject: () => void;
    pickers: PickerKind[];
    when: string;
  }[] = [
    {
      when: "a portal picker request fails",
      inject: () => dbusMock.failNextCall(),
      pickers: ["directory"],
    },
    {
      when: "a portal save request fails",
      inject: () => dbusMock.failNextCall(),
      pickers: ["save"],
    },
    {
      when: "the portal request reports an error",
      inject: () => dbusMock.failNextRequest(),
      pickers: ["directory"],
    },
    {
      when: "the portal request reports an Error object",
      inject: () => dbusMock.failNextRequestWithError(),
      pickers: ["save"],
    },
    {
      when: "the portal request times out",
      inject: () => {
        process.env.BUCKY_PORTAL_RESPONSE_TIMEOUT_MS = "1";
        dbusMock.suppressNextResponseOnce();
      },
      pickers: ["directory"],
    },
    {
      when: "the portal returns a malformed request handle",
      inject: () => dbusMock.returnMalformedHandleOnce(),
      pickers: ["directory"],
    },
    {
      when: "portal responses omit selected URIs",
      inject: () => {
        dbusMock.queueResponse([]);
        dbusMock.queueResponse([]);
      },
      pickers: ["directory", "save"],
    },
    {
      when: "portal responses contain malformed URIs",
      inject: () => {
        dbusMock.queueResponse(["not-a-file-uri"]);
        dbusMock.queueResponse(["https://example.test/report.txt"]);
      },
      pickers: ["directory", "save"],
    },
    {
      when: "portal URI results have malformed shapes",
      inject: () => {
        dbusMock.queueResponse("not-an-array");
        dbusMock.queueResponse([123]);
      },
      pickers: ["directory", "save"],
    },
  ];

  it.each(fallbackCases)(
    "falls back to Electron pickers when $when",
    async ({ inject, pickers }) => {
      await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
        inject();
        await expectElectronPickerFallbacks(pickers);
      });
    },
  );
});

describe("platform Electron pickers", () => {
  it("routes picker calls through Electron APIs", async () => {
    await withCommands([], async () => {
      await expectElectronPickerFallbacks(["directory", "save"]);
    });
  });

  it("chooses upload files and directories through Electron APIs", async () => {
    fsMock.directoryPaths.add("/tmp/upload-folder-link");
    electronMock.showOpenDialog.mockResolvedValueOnce({
      canceled: false,
      filePaths: ["/tmp/upload.txt", "/tmp/upload-folder-link"],
    });
    const { chooseUploadPaths } = await import("./platform.js");

    await expect(chooseUploadPaths()).resolves.toEqual([
      { path: "/tmp/upload.txt", kind: "file" },
      { path: "/tmp/upload-folder-link", kind: "directory" },
    ]);
    expect(fsMock.stat).toHaveBeenCalledTimes(2);
    expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
      properties: ["openFile", "openDirectory", "multiSelections"],
    });
  });

  it("keeps readable upload picker entries when another path cannot be inspected", async () => {
    fsMock.directoryPaths.add("/tmp/upload-folder");
    fsMock.statFailPaths.add("/tmp/unreadable");
    electronMock.showOpenDialog.mockResolvedValueOnce({
      canceled: false,
      filePaths: ["/tmp/upload-folder", "/tmp/unreadable", "/tmp/upload.txt"],
    });
    const { chooseUploadPaths } = await import("./platform.js");

    await expect(chooseUploadPaths()).resolves.toEqual([
      { path: "/tmp/upload-folder", kind: "directory" },
      { path: "/tmp/unreadable", kind: "file" },
      { path: "/tmp/upload.txt", kind: "file" },
    ]);
  });

  it("returns an empty upload path list when the upload picker is canceled", async () => {
    electronMock.showOpenDialog.mockResolvedValueOnce({ canceled: true, filePaths: [] });
    const { chooseUploadPaths } = await import("./platform.js");

    await expect(chooseUploadPaths()).resolves.toEqual([]);
    expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
      properties: ["openFile", "openDirectory", "multiSelections"],
    });
  });

  it("returns undefined when picker dialogs are canceled", async () => {
    await withCommands([], async () => {
      electronMock.showOpenDialog.mockResolvedValueOnce({ canceled: true, filePaths: [] });
      electronMock.showSaveDialog.mockResolvedValueOnce({ canceled: true });
      const { chooseDirectory, chooseSavePath } = await import("./platform.js");

      await expect(chooseDirectory()).resolves.toBeUndefined();
      await expect(chooseSavePath()).resolves.toBeUndefined();
    });
  });
});
