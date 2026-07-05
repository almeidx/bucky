import type { ConnectionId, ObjectRow, TabId } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DownloadSelection } from "./downloadRequestSelectionState.js";

export const connectionId = "connection-1" as ConnectionId;
export const tabId = "tab-1" as TabId;

export const source: DialogSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "",
};

export const objectRow: ObjectRow = {
  id: "object:manifest.json",
  type: "object",
  key: "manifest.json",
  displayName: "manifest.json",
};

export const prefixRow: ObjectRow = {
  id: "prefix:configs/",
  type: "prefix",
  key: "configs/",
  displayName: "configs",
};

export const defaultDestination = "/tmp/default-downloads";

export const manifestSelection: DownloadSelection = {
  keys: ["manifest.json"],
  prefixes: [],
};

export const batchSelection: DownloadSelection = {
  keys: ["manifest.json"],
  prefixes: ["configs/"],
};
