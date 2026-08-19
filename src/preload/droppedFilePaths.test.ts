/* oxlint-disable vitest/require-mock-type-parameters */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalUploadEntry } from "../shared/types.js";
import { droppedFilePaths } from "./droppedFilePaths.js";

const webUtilsMock = vi.hoisted(() => ({
  getPathForFile: vi.fn((_file: File): string => ""),
}));

vi.mock("electron", () => ({ webUtils: webUtilsMock }));

const localPaths = new Map<File, string | Error>();

function localFile(name: string, path: string | Error, contents: string[] = ["x"]): File {
  const file = new File(contents, name);
  localPaths.set(file, path);
  return file;
}

function fileEntry(name: string, fullPath: string | undefined, file: File): unknown {
  return {
    fullPath,
    isDirectory: false,
    isFile: true,
    name,
    file: vi.fn((success: (entryFile: File) => void) => success(file)),
  };
}

function failingFileEntry(name: string, fullPath: string | undefined): unknown {
  return {
    fullPath,
    isDirectory: false,
    isFile: true,
    name,
    file: vi.fn((_success: (entryFile: File) => void, failure?: (error: unknown) => void) => {
      failure?.(new Error("entry file unavailable"));
    }),
  };
}

function directoryEntry(name: string, fullPath: string | undefined, batches: unknown[][]): unknown {
  return {
    fullPath,
    isDirectory: true,
    isFile: false,
    name,
    createReader: () => {
      let index = 0;
      return {
        readEntries: vi.fn((success: (entries: unknown[]) => void) => {
          success(batches[index] ?? []);
          index += 1;
        }),
      };
    },
  };
}

function failingDirectoryEntry(name: string, fullPath: string | undefined): unknown {
  return {
    fullPath,
    isDirectory: true,
    isFile: false,
    name,
    createReader: () => ({
      readEntries: vi.fn(
        (_success: (entries: unknown[]) => void, failure?: (error: unknown) => void) => {
          failure?.(new Error("directory unavailable"));
        },
      ),
    }),
  };
}

function dropItem(file: File | null, entry?: unknown): DataTransferItem {
  return {
    kind: "file",
    getAsFile: vi.fn(() => file),
    ...(entry === undefined ? {} : { webkitGetAsEntry: vi.fn(() => entry) }),
  } as unknown as DataTransferItem;
}

function stringItem(file: File): DataTransferItem {
  return {
    kind: "string",
    getAsFile: vi.fn(() => file),
  } as unknown as DataTransferItem;
}

function getAsFileCallCounts(items: DataTransferItem[]): number[] {
  return items.map((item) => vi.mocked(item.getAsFile).mock.calls.length);
}

interface DroppedCase {
  files: File[];
  items: DataTransferItem[];
  expected: LocalUploadEntry[];
  getAsFileCalls: number[];
}

const droppedCases: { name: string; build(): DroppedCase }[] = [
  {
    name: "keeps zero-byte dropped files as files and ignores non-file items",
    build: () => {
      const visibleFile = localFile("object.txt", "/tmp/uploads/object.txt");
      const zeroByteFile = localFile("zero-byte-file", "/tmp/uploads/zero-byte-file", []);
      const items = [
        dropItem(visibleFile),
        dropItem(zeroByteFile),
        dropItem(null),
        stringItem(localFile("ignored.txt", "/tmp/uploads/ignored.txt")),
      ];
      return {
        files: [visibleFile],
        items,
        expected: [
          { path: "/tmp/uploads/object.txt", kind: "file" },
          { path: "/tmp/uploads/zero-byte-file", kind: "file" },
        ],
        getAsFileCalls: [1, 1, 1, 0],
      };
    },
  },
  {
    name: "drops blank and unresolvable local paths from upload drops",
    build: () => ({
      files: [
        localFile("blank.txt", ""),
        localFile("invalid.txt", new Error("not backed by a local file")),
        localFile("valid.txt", "/tmp/uploads/valid.txt"),
      ],
      items: [],
      expected: [{ path: "/tmp/uploads/valid.txt", kind: "file" }],
      getAsFileCalls: [],
    }),
  },
  {
    name: "infers dropped directory roots from webkit directory entries",
    build: () => {
      const indexFile = localFile("index.html", "/tmp/local-site/nested/index.html", ["html"]);
      const directChild = localFile("README.md", "/tmp/local-site/README.md", ["readme"]);
      const looseFile = localFile("loose.txt", "/tmp/loose.txt", ["loose"]);
      const nestedEntry = directoryEntry("nested", "/local-site/nested", [
        [fileEntry("index.html", "/local-site/nested/index.html", indexFile)],
        [],
      ]);
      const siteEntry = directoryEntry("local-site", "/local-site", [
        [nestedEntry, fileEntry("README.md", "/local-site/README.md", directChild)],
        [],
      ]);
      return {
        files: [indexFile, looseFile],
        items: [dropItem(null, siteEntry), dropItem(looseFile)],
        expected: [
          { path: "/tmp/local-site", kind: "directory" },
          { path: "/tmp/loose.txt", kind: "file" },
        ],
        getAsFileCalls: [1, 1],
      };
    },
  },
  {
    name: "infers Windows dropped directory roots from multi-batch directory readers",
    build: () => {
      const configFile = localFile("config.json", "C:\\workspace\\site\\nested\\config.json", [
        "{}",
      ]);
      const peerFile = localFile("peer.txt", "C:\\workspace\\peer.txt", ["peer"]);
      const siteEntry = directoryEntry("site", "\\site", [
        [failingFileEntry("missing.txt", "\\site\\missing.txt")],
        [fileEntry("config.json", "\\site\\nested\\config.json", configFile)],
        [],
      ]);
      return {
        files: [configFile, peerFile],
        items: [dropItem(null, siteEntry)],
        expected: [
          { path: "C:\\workspace\\site", kind: "directory" },
          { path: "C:\\workspace\\peer.txt", kind: "file" },
        ],
        getAsFileCalls: [1],
      };
    },
  },
  {
    name: "ignores dropped directories when descendant paths cannot identify a local root",
    build: () => {
      const rootFile = localFile("root.txt", "/", ["root"]);
      const siteEntry = directoryEntry("site", "/site", [
        [fileEntry("root.txt", "/site/root.txt", rootFile)],
        [],
      ]);
      return {
        files: [],
        items: [dropItem(null, siteEntry)],
        expected: [],
        getAsFileCalls: [1],
      };
    },
  },
  {
    name: "deduplicates nested and separator-equivalent dropped directories",
    build: () => {
      const nestedDirectoryFile = localFile("nested", "C:\\workspace\\site\\nested", []);
      const duplicateRootFile = localFile("site-duplicate", "C:/workspace/site/", []);
      const rootDirectoryFile = localFile("site", "C:\\workspace\\site", []);
      return {
        files: [],
        items: [
          dropItem(nestedDirectoryFile, directoryEntry("nested", "/nested", [[]])),
          dropItem(duplicateRootFile, directoryEntry("site", "/site", [[]])),
          dropItem(rootDirectoryFile, directoryEntry("site", "/site", [[]])),
        ],
        expected: [{ path: "C:/workspace/site/", kind: "directory" }],
        getAsFileCalls: [1, 1, 1],
      };
    },
  },
  {
    name: "ignores items whose webkit entry is not a recognizable file system entry",
    build: () => ({
      files: [],
      items: [dropItem(localFile("invalid-entry", "", []), { isDirectory: true })],
      expected: [],
      getAsFileCalls: [1],
    }),
  },
  {
    name: "uses the item's own file as a direct dropped directory path",
    build: () => ({
      files: [],
      items: [
        dropItem(
          localFile("direct-site", "/tmp/direct-site", []),
          directoryEntry("direct-site", "/direct-site", []),
        ),
      ],
      expected: [{ path: "/tmp/direct-site", kind: "directory" }],
      getAsFileCalls: [1],
    }),
  },
  {
    name: "reads dropped file entries without falling back to getAsFile",
    build: () => {
      const entryOnlyFile = localFile("entry-only.txt", "/tmp/entry-only.txt", ["entry"]);
      return {
        files: [],
        items: [dropItem(null, fileEntry("entry-only.txt", "/entry-only.txt", entryOnlyFile))],
        expected: [{ path: "/tmp/entry-only.txt", kind: "file" }],
        getAsFileCalls: [0],
      };
    },
  },
  {
    name: "falls back to the directory name when entry paths are missing",
    build: () => {
      const missingPathFile = localFile("missing-path.txt", "", ["missing"]);
      const fallbackFile = localFile("index.html", "/tmp/name-fallback/nested/index.html", [
        "html",
      ]);
      const fallbackEntry = directoryEntry("name-fallback", undefined, [
        [
          fileEntry("missing-path.txt", undefined, missingPathFile),
          fileEntry("index.html", undefined, fallbackFile),
        ],
        [],
      ]);
      return {
        files: [],
        items: [dropItem(null, fallbackEntry)],
        expected: [{ path: "/tmp/name-fallback", kind: "directory" }],
        getAsFileCalls: [1],
      };
    },
  },
  {
    name: "ignores dropped directories whose entry has no name",
    build: () => {
      const namelessFile = localFile("nameless.txt", "/tmp/nameless/nested/nameless.txt");
      const namelessEntry = directoryEntry("", undefined, [
        [fileEntry("nameless.txt", undefined, namelessFile)],
        [],
      ]);
      return {
        files: [],
        items: [dropItem(null, namelessEntry)],
        expected: [],
        getAsFileCalls: [1],
      };
    },
  },
  {
    name: "ignores dropped directories whose name is absent from the descendant path",
    build: () => {
      const missingNameFile = localFile("elsewhere.txt", "/tmp/elsewhere/nested/elsewhere.txt");
      const missingNameEntry = directoryEntry("not-in-path", undefined, [
        [fileEntry("elsewhere.txt", undefined, missingNameFile)],
        [],
      ]);
      return {
        files: [],
        items: [dropItem(null, missingNameEntry)],
        expected: [],
        getAsFileCalls: [1],
      };
    },
  },
  {
    name: "ignores dropped directories whose descendant path is too short to walk up",
    build: () => {
      const shortPathFile = localFile("short.txt", "short.txt");
      const shortPathEntry = directoryEntry("short-root", "/short-root", [
        [fileEntry("short.txt", "/short-root/nested/short.txt", shortPathFile)],
        [],
      ]);
      return {
        files: [],
        items: [dropItem(null, shortPathEntry)],
        expected: [],
        getAsFileCalls: [1],
      };
    },
  },
  {
    name: "ignores dropped directories with no readable descendants",
    build: () => ({
      files: [],
      items: [dropItem(null, directoryEntry("empty-site", "/empty-site", [[]]))],
      expected: [],
      getAsFileCalls: [1],
    }),
  },
  {
    name: "continues dropped directory inference after unreadable entry callbacks",
    build: () => {
      const mismatchedFile = localFile("index.html", "/tmp/mismatch-root/site/index.html", [
        "html",
      ]);
      const relativeFile = localFile("file.txt", "workspace/relative-site/file.txt", ["relative"]);
      const siteEntry = directoryEntry("site", "/site", [
        [
          failingFileEntry("missing.txt", "/site/missing.txt"),
          directoryEntry("empty", "/site/empty", [[]]),
          fileEntry("index.html", "/other/index.html", mismatchedFile),
        ],
        [],
      ]);
      const relativeEntry = directoryEntry("relative-site", undefined, [
        [fileEntry("file.txt", undefined, relativeFile)],
        [],
      ]);
      return {
        files: [],
        items: [
          dropItem(null, failingDirectoryEntry("read-failure", "/read-failure")),
          dropItem(null, siteEntry),
          dropItem(null, relativeEntry),
        ],
        expected: [
          { path: "/tmp/mismatch-root/site", kind: "directory" },
          { path: "workspace/relative-site", kind: "directory" },
        ],
        getAsFileCalls: [1, 1, 1],
      };
    },
  },
];

describe("droppedFilePaths", () => {
  beforeEach(() => {
    localPaths.clear();
    webUtilsMock.getPathForFile.mockReset();
    webUtilsMock.getPathForFile.mockImplementation((file: File): string => {
      const path = localPaths.get(file);
      if (path instanceof Error) {
        throw path;
      }
      return path ?? "";
    });
  });

  it.each(droppedCases)("$name", async ({ build }) => {
    const { files, items, expected, getAsFileCalls } = build();

    await expect(droppedFilePaths(files, items)).resolves.toEqual(expected);
    expect(getAsFileCallCounts(items)).toEqual(getAsFileCalls);
  });
});
