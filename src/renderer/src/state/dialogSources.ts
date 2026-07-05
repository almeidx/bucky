import type { BrowseTabState, ConnectionId } from "../../../shared/types.js";

export interface DialogSource {
  tabId: BrowseTabState["id"];
  connectionId: ConnectionId;
  bucket: string;
  prefix: string;
}

export interface ConnectionDialogSource {
  tabId: BrowseTabState["id"];
  connectionId: ConnectionId;
}

export interface BucketSelectionSource extends ConnectionDialogSource {
  bucket?: string;
  prefix: string;
}

export interface ConnectionSelectionSource {
  tabId: BrowseTabState["id"];
  connectionId?: ConnectionId;
  bucket?: string;
  prefix: string;
}

export type CopyContextSource = DialogSource | ConnectionDialogSource;
