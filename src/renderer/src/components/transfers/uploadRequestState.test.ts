import { describe, expect, it } from "vitest";
import type { ConnectionId, TabId } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import {
  DROPPED_UPLOAD_NO_PATHS_STATUS,
  droppedUploadInspectionFailedObjectPage,
  droppedUploadNoPathsObjectPage,
  uploadDialogState,
  uploadFileSelectionFailedObjectPage,
  uploadStartFailedObjectPage,
  uploadStartRequest,
  usableUploadEntries,
} from "./uploadRequestState.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
const source: DialogSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "configs/",
};

describe("uploadRequestState", () => {
  it("keeps usable upload entries without trimming or deduplicating selected values", () => {
    expect(
      usableUploadEntries([
        { path: "", kind: "file" },
        { path: " ", kind: "directory" },
        { path: "\t", kind: "file" },
        { path: "/tmp/site", kind: "directory" },
        { path: " /tmp/spaced ", kind: "file" },
      ]),
    ).toEqual([
      { path: "/tmp/site", kind: "directory" },
      { path: " /tmp/spaced ", kind: "file" },
    ]);
  });

  it("builds upload dialog state from usable entries", () => {
    expect(
      uploadDialogState(
        [
          { path: "", kind: "file" },
          { path: "/tmp/site", kind: "directory" },
        ],
        source,
      ),
    ).toEqual({
      kind: "upload",
      entries: [{ path: "/tmp/site", kind: "directory" }],
      source,
      prefix: "configs/",
      conflictPolicy: "overwrite",
    });
    expect(
      uploadDialogState(
        [
          { path: "", kind: "file" },
          { path: " ", kind: "directory" },
        ],
        source,
      ),
    ).toBeUndefined();
  });

  it("builds upload start requests from dialog state", () => {
    const dialog = uploadDialogState([{ path: "/tmp/site", kind: "directory" }], source);

    expect(dialog ? uploadStartRequest({ ...dialog, conflictPolicy: "skip" }) : undefined).toEqual({
      connectionId,
      bucket: "example-backups",
      prefix: "configs/",
      paths: ["/tmp/site"],
      conflictPolicy: "skip",
    });
  });

  it("builds upload failure object-page states without dropping rows", () => {
    expect(
      uploadFileSelectionFailedObjectPage(objectPage(), new Error("Portal unavailable.")),
    ).toEqual({
      ...objectPage(),
      status: "Upload file selection failed: Portal unavailable.",
    });
    expect(uploadStartFailedObjectPage(objectPage(), new Error("Queue unavailable."))).toEqual({
      ...objectPage(),
      status: "Upload start failed: Queue unavailable.",
    });
    expect(
      droppedUploadInspectionFailedObjectPage(objectPage(), new Error("Local file access denied.")),
    ).toEqual({
      ...objectPage(),
      status: "Dropped upload inspection failed: Local file access denied.",
    });
    expect(droppedUploadNoPathsObjectPage(objectPage())).toEqual({
      ...objectPage(),
      status: DROPPED_UPLOAD_NO_PATHS_STATUS,
    });
  });
});

function objectPage(): ObjectPageState {
  return {
    rows: [
      {
        id: "object:configs/app.json",
        type: "object",
        key: "configs/app.json",
        displayName: "app.json",
      },
    ],
    isTruncated: false,
    loading: false,
    status: "Loaded configs.",
    fullyLoaded: true,
  };
}
