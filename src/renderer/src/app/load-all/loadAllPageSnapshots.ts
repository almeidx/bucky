import type { ObjectRow } from "../../../../shared/types.js";

export interface LoadAllPageSnapshot {
  continuationToken: string | undefined;
  isTruncated: boolean;
  rows: ObjectRow[];
}

export interface LoadAllProgressSnapshot extends LoadAllPageSnapshot {
  statusMessage: string;
}

export interface LoadAllFailureSnapshot extends LoadAllPageSnapshot {
  status?: string;
}
