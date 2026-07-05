import type { ConnectionId, TabId } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { MetadataDialogState } from "../../state/dialogStore.js";

export const metadataDialogSource: DialogSource = {
  tabId: "tab-1" as TabId,
  connectionId: "connection-1" as ConnectionId,
  bucket: "example-backups",
  prefix: "logs/",
};

export function makeMetadataDialog(patch: Partial<MetadataDialogState> = {}): MetadataDialogState {
  return {
    kind: "metadata",
    source: metadataDialogSource,
    key: "logs/app.json",
    contentType: "",
    contentDisposition: "",
    contentEncoding: "",
    cacheControl: "",
    userMetadata: "",
    original: { userMetadata: {} },
    ...patch,
  };
}
