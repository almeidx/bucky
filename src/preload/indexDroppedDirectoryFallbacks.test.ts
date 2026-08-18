/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  electronMock,
  loadPreloadApi,
  makeDirectoryEntry,
  makeFileEntry,
  resetPreloadTestHarness,
  restorePreloadTestEnvironment,
} from "./indexTestHarness.js";

describe("preload bridge dropped directory fallbacks", () => {
  beforeEach(() => {
    resetPreloadTestHarness();
  });

  afterEach(() => {
    restorePreloadTestEnvironment();
  });

  it("handles direct and opaque dropped directory entry fallbacks", async () => {
    const api = await loadPreloadApi();
    const directDirectory = new File([], "direct-site");
    const entryOnlyFile = new File(["entry"], "entry-only.txt");
    const missingPathFile = new File(["missing"], "missing-path.txt");
    const fallbackFile = new File(["html"], "index.html");
    const namelessFile = new File(["x"], "nameless.txt");
    const missingNameFile = new File(["x"], "elsewhere.txt");
    const shortPathFile = new File(["x"], "short.txt");
    electronMock.webUtils.getPathForFile.mockImplementation((file: File) => {
      if (file === directDirectory) {
        return "/tmp/direct-site";
      }
      if (file === entryOnlyFile) {
        return "/tmp/entry-only.txt";
      }
      if (file === fallbackFile) {
        return "/tmp/name-fallback/nested/index.html";
      }
      if (file === namelessFile) {
        return "/tmp/nameless/nested/nameless.txt";
      }
      if (file === missingNameFile) {
        return "/tmp/elsewhere/nested/elsewhere.txt";
      }
      if (file === shortPathFile) {
        return "short.txt";
      }
      return "";
    });
    const directEntry = makeDirectoryEntry("direct-site", "/direct-site", []);
    const entryOnlyEntry = makeFileEntry("entry-only.txt", "/entry-only.txt", entryOnlyFile);
    const fallbackEntry = makeDirectoryEntry("name-fallback", undefined, [
      [
        makeFileEntry("missing-path.txt", undefined, missingPathFile),
        makeFileEntry("index.html", undefined, fallbackFile),
      ],
      [],
    ]);
    const namelessEntry = makeDirectoryEntry("", undefined, [
      [makeFileEntry("nameless.txt", undefined, namelessFile)],
      [],
    ]);
    const missingNameEntry = makeDirectoryEntry("not-in-path", undefined, [
      [makeFileEntry("elsewhere.txt", undefined, missingNameFile)],
      [],
    ]);
    const shortPathEntry = makeDirectoryEntry("short-root", "/short-root", [
      [makeFileEntry("short.txt", "/short-root/nested/short.txt", shortPathFile)],
      [],
    ]);
    const emptyEntry = makeDirectoryEntry("empty-site", "/empty-site", [[]]);
    const invalidEntryItem = {
      kind: "file",
      getAsFile: vi.fn(() => new File([], "invalid-entry")),
      webkitGetAsEntry: vi.fn(() => ({ isDirectory: true })),
    } as unknown as DataTransferItem;
    const directItem = {
      kind: "file",
      getAsFile: vi.fn(() => directDirectory),
      webkitGetAsEntry: vi.fn(() => directEntry),
    } as unknown as DataTransferItem;
    const entryOnlyItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => entryOnlyEntry),
    } as unknown as DataTransferItem;
    const fallbackItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => fallbackEntry),
    } as unknown as DataTransferItem;
    const namelessItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => namelessEntry),
    } as unknown as DataTransferItem;
    const missingNameItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => missingNameEntry),
    } as unknown as DataTransferItem;
    const shortPathItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => shortPathEntry),
    } as unknown as DataTransferItem;
    const emptyItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => emptyEntry),
    } as unknown as DataTransferItem;

    await expect(
      api.droppedFilePaths(
        [],
        [
          invalidEntryItem,
          directItem,
          entryOnlyItem,
          fallbackItem,
          namelessItem,
          missingNameItem,
          shortPathItem,
          emptyItem,
        ],
      ),
    ).resolves.toEqual([
      { path: "/tmp/direct-site", kind: "directory" },
      { path: "/tmp/name-fallback", kind: "directory" },
      { path: "/tmp/entry-only.txt", kind: "file" },
    ]);
    expect(directItem.getAsFile).toHaveBeenCalledOnce();
    expect(entryOnlyItem.getAsFile).not.toHaveBeenCalled();
    expect(fallbackItem.getAsFile).toHaveBeenCalledOnce();
    expect(namelessItem.getAsFile).toHaveBeenCalledOnce();
    expect(missingNameItem.getAsFile).toHaveBeenCalledOnce();
    expect(shortPathItem.getAsFile).toHaveBeenCalledOnce();
    expect(emptyItem.getAsFile).toHaveBeenCalledOnce();
  });
});
