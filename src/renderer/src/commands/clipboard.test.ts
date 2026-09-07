import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import type { BrowseTabState, ConnectionId, ObjectRow, TabId } from "../../../shared/types.js";
import type { CopyContextSource } from "../state/dialogSources.js";
import type { ObjectPageState, ObjectPageUpdater } from "../state/objectPageStore.js";
import {
  publicObjectUrl,
  copyFailedObjectPage,
  copySelectionLabel,
  copySelectionText,
  staleCopyObjectPage,
} from "./clipboardState.js";
import { createClipboardWriteAction } from "./clipboardWriteAction.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

const STALE_STATUS = "Copy context changed. Repeat the copy action to continue.";

function objectRow(key: string): ObjectRow {
  return {
    displayName: key.split("/").at(-1) ?? key,
    id: `object:${key}`,
    key,
    type: "object",
  };
}

function objectPage(): ObjectPageState {
  return {
    fullyLoaded: false,
    isTruncated: false,
    loading: false,
    rows: [],
    status: "Ready.",
  };
}

function source(prefix = "docs/"): CopyContextSource {
  return {
    bucket: "example-backups",
    connectionId,
    prefix,
    tabId,
  };
}

function tab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    bucket: "example-backups",
    connectionId,
    filterText: "",
    id: tabId,
    loaded: true,
    prefix: "docs/",
    selectedKeys: [],
    ...patch,
  };
}

function applyObjectPageUpdate(update: ObjectPageUpdater): ObjectPageState {
  return typeof update === "function" ? update(objectPage()) : update;
}

describe("clipboard selection text", () => {
  const rows = [objectRow("logs/a.txt"), objectRow("logs/b.txt")];

  it.each([
    ["key" as const, "Copy 2 selected keys", "logs/a.txt\nlogs/b.txt"],
    [
      "uri" as const,
      "Copy 2 selected S3 URIs",
      "s3://example-backups/logs/a.txt\ns3://example-backups/logs/b.txt",
    ],
  ])("builds the %s selection label and text", (kind, label, text) => {
    expect(copySelectionLabel(kind, rows.length)).toBe(label);
    expect(copySelectionText(kind, rows, source("logs/"))).toBe(text);
  });

  it("does not produce URI text without a bucket source", () => {
    expect(copySelectionText("uri", [objectRow("a.txt")], undefined)).toBeUndefined();
  });
});

describe("clipboard failure statuses", () => {
  it.each([
    ["stale copy context", () => staleCopyObjectPage(objectPage()), STALE_STATUS],
    [
      "write failure",
      () => copyFailedObjectPage(objectPage(), "Copy selected keys", new Error("Denied")),
      "Copy selected keys failed: Denied",
    ],
  ])("builds the object-page status for %s", (_name, build, status) => {
    expect(build()).toEqual({ ...objectPage(), status });
  });
});

describe("clipboard write action", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("writes clipboard text without mutating object-page status", async () => {
    const toastSuccess = vi.spyOn(toast, "success").mockImplementation(() => "toast-id");
    const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>();
    const writeText = vi.fn<(text: string) => Promise<void>>(async () => undefined);
    const copyText = createClipboardWriteAction({
      latestActiveTab: () => tab(),
      setObjectPage,
      writeText,
    });

    await copyText("Copy selected keys", "docs/report.txt", source());

    expect(writeText).toHaveBeenCalledWith("docs/report.txt");
    expect(setObjectPage).not.toHaveBeenCalled();
    expect(toastSuccess).toHaveBeenCalledWith("Selected keys copied");
  });

  it("marks copy requests stale when the source tab changed before write failure", async () => {
    const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>();
    const copyText = createClipboardWriteAction({
      latestActiveTab: () => tab({ bucket: "logs" }),
      setObjectPage,
      writeText: vi.fn<(text: string) => Promise<void>>(async () => {
        throw new Error("Denied");
      }),
    });

    await copyText("Copy selected keys", "docs/report.txt", source());

    expect(applyObjectPageUpdate(setObjectPage.mock.calls[0]![0])).toEqual({
      ...objectPage(),
      status: STALE_STATUS,
    });
  });

  it("surfaces write failures while the copy source is still current", async () => {
    const toastError = vi.spyOn(toast, "error").mockImplementation(() => "toast-id");
    const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>();
    const copyText = createClipboardWriteAction({
      latestActiveTab: () => tab(),
      setObjectPage,
      writeText: vi.fn<(text: string) => Promise<void>>(async () => {
        throw new Error("Denied");
      }),
    });

    await copyText("Copy selected keys", "docs/report.txt", source());

    expect(applyObjectPageUpdate(setObjectPage.mock.calls[0]![0])).toEqual({
      ...objectPage(),
      status: "Copy selected keys failed: Denied",
    });
    expect(toastError).not.toHaveBeenCalled();
  });
});

describe("public object URLs", () => {
  const connection = {
    endpoint: "https://objects.example.test/base/",
    region: "eu-west-1",
    addressing: "path" as const,
    bucketRegions: {},
  };
  it("encodes object keys without losing prefix separators or literal percent signs", () => {
    expect(publicObjectUrl(connection, "photos", "a folder/猫 #?%+.png")).toBe(
      "https://objects.example.test/base/photos/a%20folder/%E7%8C%AB%20%23%3F%25%2B.png",
    );
  });
  it("supports virtual hosting, ports and endpoint paths", () => {
    expect(
      publicObjectUrl(
        {
          ...connection,
          endpoint: "https://objects.example.test:9443/base/",
          addressing: "virtual",
        },
        "photos",
        "a//b.txt",
      ),
    ).toBe("https://photos.objects.example.test:9443/base/a//b.txt");
  });
  it("uses the bucket region for the default AWS endpoint", () => {
    expect(
      publicObjectUrl(
        {
          ...connection,
          endpoint: "https://s3.amazonaws.com",
          addressing: "virtual",
          bucketRegions: { photos: "eu-west-2" },
        },
        "photos",
        "a.txt",
      ),
    ).toBe("https://photos.s3.eu-west-2.amazonaws.com/a.txt");
  });
  it("does not copy endpoint credentials, queries or fragments", () => {
    expect(
      publicObjectUrl(
        { ...connection, endpoint: "https://user:secret@example.test/?token=secret#hash" },
        "photos",
        "a.txt",
      ),
    ).toBe("https://example.test/photos/a.txt");
  });
  it("rejects non-web endpoints", () => {
    expect(() =>
      publicObjectUrl({ ...connection, endpoint: "file:///tmp/" }, "photos", "a.txt"),
    ).toThrow("HTTP or HTTPS");
  });
});
