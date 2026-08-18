/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  electronMock,
  loadPreloadApi,
  makeDirectoryEntry,
  makeFailingFileEntry,
  makeFileEntry,
  resetPreloadTestHarness,
  restorePreloadTestEnvironment,
} from "./indexTestHarness.js";

describe("preload bridge dropped upload paths", () => {
  beforeEach(() => {
    resetPreloadTestHarness();
  });

  afterEach(() => {
    restorePreloadTestEnvironment();
  });

  it("extracts dropped upload entries without inferring directories from zero-byte files", async () => {
    const api = await loadPreloadApi();
    const visibleFile = new File(["x"], "object.txt");
    const duplicateItem = {
      kind: "file",
      getAsFile: vi.fn(() => visibleFile),
    } as unknown as DataTransferItem;
    const zeroByteFile = new File([], "zero-byte-file");
    const zeroByteFileItem = {
      kind: "file",
      getAsFile: vi.fn(() => zeroByteFile),
    } as unknown as DataTransferItem;
    const emptyDirectoryItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
    } as unknown as DataTransferItem;
    const textItem = {
      kind: "string",
      getAsFile: vi.fn(() => new File(["ignored"], "ignored.txt")),
    } as unknown as DataTransferItem;

    await expect(
      api.droppedFilePaths(
        [visibleFile],
        [duplicateItem, zeroByteFileItem, emptyDirectoryItem, textItem],
      ),
    ).resolves.toEqual([
      { path: "/tmp/uploads/object.txt", kind: "file" },
      { path: "/tmp/uploads/zero-byte-file", kind: "file" },
    ]);
    expect(duplicateItem.getAsFile).toHaveBeenCalledOnce();
    expect(zeroByteFileItem.getAsFile).toHaveBeenCalledOnce();
    expect(emptyDirectoryItem.getAsFile).toHaveBeenCalledOnce();
    expect(textItem.getAsFile).not.toHaveBeenCalled();
  });

  it("drops blank and invalid local paths from upload drops", async () => {
    const api = await loadPreloadApi();
    const blankFile = new File(["x"], "blank.txt");
    const invalidFile = new File(["x"], "invalid.txt");
    const validFile = new File(["x"], "valid.txt");
    electronMock.webUtils.getPathForFile.mockImplementation((file: File) => {
      if (file.name === "blank.txt") {
        return "";
      }
      if (file.name === "invalid.txt") {
        throw new Error("not backed by a local file");
      }
      return `/tmp/uploads/${file.name}`;
    });

    await expect(api.droppedFilePaths([blankFile, invalidFile, validFile])).resolves.toEqual([
      { path: "/tmp/uploads/valid.txt", kind: "file" },
    ]);
  });

  it("infers dropped directory roots from webkit directory entries", async () => {
    const api = await loadPreloadApi();
    const indexFile = new File(["html"], "index.html");
    const directChild = new File(["readme"], "README.md");
    const looseFile = new File(["loose"], "loose.txt");
    electronMock.webUtils.getPathForFile.mockImplementation((file: File) => {
      if (file === indexFile) {
        return "/tmp/local-site/nested/index.html";
      }
      if (file === directChild) {
        return "/tmp/local-site/README.md";
      }
      if (file === looseFile) {
        return "/tmp/loose.txt";
      }
      return "";
    });
    const indexEntry = makeFileEntry("index.html", "/local-site/nested/index.html", indexFile);
    const nestedEntry = makeDirectoryEntry("nested", "/local-site/nested", [[indexEntry], []]);
    const readmeEntry = makeFileEntry("README.md", "/local-site/README.md", directChild);
    const siteEntry = makeDirectoryEntry("local-site", "/local-site", [
      [nestedEntry, readmeEntry],
      [],
    ]);
    const directoryItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => siteEntry),
    } as unknown as DataTransferItem;
    const looseItem = {
      kind: "file",
      getAsFile: vi.fn(() => looseFile),
    } as unknown as DataTransferItem;

    await expect(
      api.droppedFilePaths([indexFile, looseFile], [directoryItem, looseItem]),
    ).resolves.toEqual([
      { path: "/tmp/local-site", kind: "directory" },
      { path: "/tmp/loose.txt", kind: "file" },
    ]);
    expect(directoryItem.getAsFile).toHaveBeenCalledOnce();
    expect(looseItem.getAsFile).toHaveBeenCalledOnce();
  });

  it("infers Windows dropped directory roots from multi-batch directory readers", async () => {
    const api = await loadPreloadApi();
    const configFile = new File(["{}"], "config.json");
    const peerFile = new File(["peer"], "peer.txt");
    electronMock.webUtils.getPathForFile.mockImplementation((file: File) => {
      if (file === configFile) {
        return "C:\\workspace\\site\\nested\\config.json";
      }
      if (file === peerFile) {
        return "C:\\workspace\\peer.txt";
      }
      return "";
    });
    const unreadableEntry = makeFailingFileEntry("missing.txt", "\\site\\missing.txt");
    const configEntry = makeFileEntry("config.json", "\\site\\nested\\config.json", configFile);
    const siteEntry = makeDirectoryEntry("site", "\\site", [[unreadableEntry], [configEntry], []]);
    const directoryItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => siteEntry),
    } as unknown as DataTransferItem;

    await expect(api.droppedFilePaths([configFile, peerFile], [directoryItem])).resolves.toEqual([
      { path: "C:\\workspace\\site", kind: "directory" },
      { path: "C:\\workspace\\peer.txt", kind: "file" },
    ]);
    expect(directoryItem.getAsFile).toHaveBeenCalledOnce();
  });

  it("ignores dropped directories when descendant paths cannot identify a local root", async () => {
    const api = await loadPreloadApi();
    const rootFile = new File(["root"], "root.txt");
    electronMock.webUtils.getPathForFile.mockImplementation((file: File) => {
      if (file === rootFile) {
        return "/";
      }
      return "";
    });
    const rootEntry = makeFileEntry("root.txt", "/site/root.txt", rootFile);
    const siteEntry = makeDirectoryEntry("site", "/site", [[rootEntry], []]);
    const directoryItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => siteEntry),
    } as unknown as DataTransferItem;

    await expect(api.droppedFilePaths([], [directoryItem])).resolves.toEqual([]);
    expect(directoryItem.getAsFile).toHaveBeenCalledOnce();
  });

  it("deduplicates nested and separator-equivalent dropped directories", async () => {
    const api = await loadPreloadApi();
    const nestedDirectoryFile = new File([], "nested");
    const duplicateRootFile = new File([], "site-duplicate");
    const rootDirectoryFile = new File([], "site");
    electronMock.webUtils.getPathForFile.mockImplementation((file: File) => {
      if (file === nestedDirectoryFile) {
        return "C:\\workspace\\site\\nested";
      }
      if (file === duplicateRootFile) {
        return "C:/workspace/site/";
      }
      if (file === rootDirectoryFile) {
        return "C:\\workspace\\site";
      }
      return "";
    });
    const directoryItem = (file: File, name: string): DataTransferItem =>
      ({
        kind: "file",
        getAsFile: vi.fn(() => file),
        webkitGetAsEntry: vi.fn(() => makeDirectoryEntry(name, `/${name}`, [[]])),
      }) as unknown as DataTransferItem;

    await expect(
      api.droppedFilePaths(
        [],
        [
          directoryItem(nestedDirectoryFile, "nested"),
          directoryItem(duplicateRootFile, "site"),
          directoryItem(rootDirectoryFile, "site"),
        ],
      ),
    ).resolves.toEqual([{ path: "C:/workspace/site/", kind: "directory" }]);
  });
});
