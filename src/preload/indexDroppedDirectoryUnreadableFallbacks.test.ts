/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  electronMock,
  loadPreloadApi,
  makeDirectoryEntry,
  makeFailingDirectoryEntry,
  makeFailingFileEntry,
  makeFileEntry,
  resetPreloadTestHarness,
  restorePreloadTestEnvironment,
} from "./indexTestHarness.js";

describe("preload bridge dropped directory unreadable fallbacks", () => {
  beforeEach(() => {
    resetPreloadTestHarness();
  });

  afterEach(() => {
    restorePreloadTestEnvironment();
  });

  it("continues dropped directory inference after unreadable entry callbacks", async () => {
    const api = await loadPreloadApi();
    const mismatchedFile = new File(["html"], "index.html");
    const relativeFile = new File(["relative"], "file.txt");
    electronMock.webUtils.getPathForFile.mockImplementation((file: File) => {
      if (file === mismatchedFile) {
        return "/tmp/mismatch-root/site/index.html";
      }
      if (file === relativeFile) {
        return "workspace/relative-site/file.txt";
      }
      return "";
    });
    const unreadableFileEntry = makeFailingFileEntry("missing.txt", "/site/missing.txt");
    const emptyNestedEntry = makeDirectoryEntry("empty", "/site/empty", [[]]);
    const mismatchedEntry = makeFileEntry("index.html", "/other/index.html", mismatchedFile);
    const siteEntry = makeDirectoryEntry("site", "/site", [
      [unreadableFileEntry, emptyNestedEntry, mismatchedEntry],
      [],
    ]);
    const readFailureEntry = makeFailingDirectoryEntry("read-failure", "/read-failure");
    const relativeEntry = makeDirectoryEntry("relative-site", undefined, [
      [makeFileEntry("file.txt", undefined, relativeFile)],
      [],
    ]);
    const siteItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => siteEntry),
    } as unknown as DataTransferItem;
    const readFailureItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => readFailureEntry),
    } as unknown as DataTransferItem;
    const relativeItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => relativeEntry),
    } as unknown as DataTransferItem;

    await expect(
      api.droppedFilePaths([], [readFailureItem, siteItem, relativeItem]),
    ).resolves.toEqual([
      { path: "/tmp/mismatch-root/site", kind: "directory" },
      { path: "workspace/relative-site", kind: "directory" },
    ]);
    expect(readFailureItem.getAsFile).toHaveBeenCalledOnce();
    expect(siteItem.getAsFile).toHaveBeenCalledOnce();
    expect(relativeItem.getAsFile).toHaveBeenCalledOnce();
  });
});
