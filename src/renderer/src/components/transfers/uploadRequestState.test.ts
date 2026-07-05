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
  usableUploadPaths,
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
  it("keeps usable upload paths without trimming or deduplicating selected values", () => {
    expect(usableUploadPaths(["", " ", "\t", "/tmp/site", " /tmp/spaced "])).toEqual([
      "/tmp/site",
      " /tmp/spaced ",
    ]);
  });

  it("builds upload dialog state from usable paths", () => {
    expect(uploadDialogState(["", "/tmp/site"], source)).toEqual({
      kind: "upload",
      paths: ["/tmp/site"],
      source,
      prefix: "configs/",
      conflictPolicy: "overwrite",
    });
    expect(uploadDialogState(["", " "], source)).toBeUndefined();
  });

  it("builds upload start requests from dialog state", () => {
    const dialog = uploadDialogState(["/tmp/site"], source);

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
