import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionId, TabId } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import { createUploadDropRunner, type UploadDropApi } from "./uploadDropRunner.js";
import type { UploadDropPayload } from "./uploadDropState.js";
import { DROPPED_UPLOAD_NO_PATHS_STATUS } from "./uploadRequestState.js";
import { createUploadRequestSequence } from "./uploadRequestSequence.js";
import { createUploadStaleGuards, STALE_UPLOAD_TARGET_STATUS } from "./uploadStaleGuards.js";

const tabId = "tab-1" as TabId;
const connectionId = "connection-1" as ConnectionId;
const source: DialogSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "configs/",
};

type DroppedFilePaths = UploadDropApi["droppedFilePaths"];

describe("uploadDropRunner", () => {
  it("inspects dropped file paths and requests upload for resolved paths", async () => {
    const payload = uploadDropPayload();
    const harness = createHarness({
      droppedFilePaths: vi.fn<DroppedFilePaths>(async () => [
        { path: "/tmp/app.json", kind: "file" },
      ]),
    });

    await harness.runner.inspectDroppedUpload(payload, source);

    expect(harness.droppedFilePaths).toHaveBeenCalledWith(payload.files, payload.items);
    expect(harness.requestUpload).toHaveBeenCalledWith(
      [{ path: "/tmp/app.json", kind: "file" }],
      source,
      expect.any(Object),
    );
    expect(harness.page.status).toBe("Ready.");
  });

  it("records inspection failures on the object page", async () => {
    const harness = createHarness({
      droppedFilePaths: vi.fn<DroppedFilePaths>(async () => {
        throw new Error("Local file access denied.");
      }),
    });

    await harness.runner.inspectDroppedUpload(uploadDropPayload(), source);

    expect(harness.requestUpload).not.toHaveBeenCalled();
    expect(harness.page.status).toBe("Dropped upload inspection failed: Local file access denied.");
  });

  it("records dropped uploads that expose no local paths", async () => {
    const harness = createHarness({
      droppedFilePaths: vi.fn<DroppedFilePaths>(async () => []),
    });

    await harness.runner.inspectDroppedUpload(uploadDropPayload(), source);

    expect(harness.requestUpload).not.toHaveBeenCalled();
    expect(harness.page.status).toBe(DROPPED_UPLOAD_NO_PATHS_STATUS);
  });

  it("ignores older same-target drop inspection after a newer review opens", async () => {
    const older = Promise.withResolvers<Awaited<ReturnType<DroppedFilePaths>>>();
    const droppedFilePaths = vi
      .fn<DroppedFilePaths>()
      .mockImplementationOnce(() => older.promise)
      .mockResolvedValueOnce([{ path: "/tmp/newer.json", kind: "file" }]);
    const harness = createHarness({ droppedFilePaths });

    const olderInspection = harness.runner.inspectDroppedUpload(uploadDropPayload(), source);
    await harness.runner.inspectDroppedUpload(uploadDropPayload(), source);
    older.resolve([{ path: "/tmp/older.json", kind: "file" }]);
    await olderInspection;

    expect(harness.requestUpload).toHaveBeenCalledOnce();
    expect(harness.requestUpload).toHaveBeenCalledWith(
      [{ path: "/tmp/newer.json", kind: "file" }],
      source,
      expect.any(Object),
    );
  });

  it.each([
    {
      name: "empty",
      droppedFilePaths: () => vi.fn<DroppedFilePaths>(async () => []),
    },
    {
      name: "failed",
      droppedFilePaths: () =>
        vi.fn<DroppedFilePaths>(async () => {
          throw new Error("Local file access denied.");
        }),
    },
  ])(
    "guards $name inspection settlements after the destination changes",
    async ({ droppedFilePaths }) => {
      const harness = createHarness({ activeTab: null, droppedFilePaths: droppedFilePaths() });

      await harness.runner.inspectDroppedUpload(uploadDropPayload(), source);

      expect(harness.requestUpload).not.toHaveBeenCalled();
      expect(harness.page.status).toBe(STALE_UPLOAD_TARGET_STATUS);
    },
  );
});

function createHarness(
  options: { activeTab?: BrowseTabState | null; droppedFilePaths?: DroppedFilePaths } = {},
) {
  let page = objectPage();
  const droppedFilePaths =
    options.droppedFilePaths ??
    vi.fn<DroppedFilePaths>(async () => [{ path: "/tmp/app.json", kind: "file" }]);
  const requestUpload = vi.fn<Parameters<typeof createUploadDropRunner>[0]["requestUpload"]>(
    async () => undefined,
  );
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const requestSequence = createUploadRequestSequence();
  const staleGuards = createUploadStaleGuards({
    latestActiveTab: () =>
      options.activeTab === undefined ? tab() : (options.activeTab ?? undefined),
    setDialog: () => undefined,
    setObjectPage,
  });
  const runner = createUploadDropRunner({
    api: { droppedFilePaths },
    requestSequence,
    requestUpload,
    setObjectPage,
    staleGuards,
  });

  return {
    droppedFilePaths,
    get page() {
      return page;
    },
    requestUpload,
    runner,
  };
}

function tab(): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "configs/",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
  };
}

function uploadDropPayload(): UploadDropPayload {
  return {
    files: [{ name: "app.json" } as File],
    items: [{ kind: "file" } as DataTransferItem],
  };
}

function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: false,
  };
}
