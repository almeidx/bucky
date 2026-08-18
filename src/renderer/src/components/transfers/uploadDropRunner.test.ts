import { describe, expect, it, vi } from "vitest";
import type { ConnectionId, TabId } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import { createUploadDropRunner, type UploadDropApi } from "./uploadDropRunner.js";
import type { UploadDropPayload } from "./uploadDropState.js";
import { DROPPED_UPLOAD_NO_PATHS_STATUS } from "./uploadRequestState.js";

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
});

function createHarness(options: { droppedFilePaths?: DroppedFilePaths } = {}) {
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
  const runner = createUploadDropRunner({
    api: { droppedFilePaths },
    requestUpload,
    setObjectPage,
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
