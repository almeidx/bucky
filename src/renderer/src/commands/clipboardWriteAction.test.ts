import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import type { BrowseTabState, ConnectionId, TabId } from "../../../shared/types.js";
import type { CopyContextSource } from "../state/dialogSources.js";
import type { ObjectPageState, ObjectPageUpdater } from "../state/objectPageStore.js";
import { createClipboardWriteAction } from "./clipboardWriteAction.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

describe("clipboardWriteAction", () => {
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
      status: "Copy context changed. Repeat the copy action to continue.",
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
    expect(toastError).toHaveBeenCalledWith("Copy selected keys failed: Denied");
  });
});

function applyObjectPageUpdate(update: ObjectPageUpdater): ObjectPageState {
  return typeof update === "function" ? update(objectPage()) : update;
}

function source(): CopyContextSource {
  return {
    bucket: "example-backups",
    connectionId,
    prefix: "docs/",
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

function objectPage(): ObjectPageState {
  return {
    fullyLoaded: false,
    isTruncated: false,
    loading: false,
    rows: [],
    status: "Ready.",
  };
}
