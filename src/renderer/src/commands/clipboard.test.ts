import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import type { BrowseTabState, ConnectionId, ObjectRow, TabId } from "../../../shared/types.js";
import type { CopyContextSource } from "../state/dialogSources.js";
import type { ObjectPageState, ObjectPageUpdater } from "../state/objectPageStore.js";
import {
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
