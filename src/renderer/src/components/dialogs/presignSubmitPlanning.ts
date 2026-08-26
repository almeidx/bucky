import type { BuckyApi } from "../../../../preload/api.js";
import {
  DEFAULT_PRESIGN_SECONDS,
  MAX_SIGV4_PRESIGN_SECONDS,
} from "../../../../shared/constants.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogStore.js";

export const PRESIGN_SUBMIT_STALE_STATUS =
  "Presign selection changed. Select the object again to create a presigned URL.";

export type PresignSubmitRequest = Parameters<BuckyApi["presign"]>[0];

export interface PresignSubmitContext {
  expires: number;
  filename?: string;
  key: string;
  requestRevision: number;
  source: DialogSource;
}

export type PresignSubmitIdentity = Omit<PresignSubmitContext, "requestRevision">;

export type PresignSubmitPlan =
  | { kind: "noop" }
  | { kind: "stale"; source: DialogSource }
  | { kind: "submit"; identity: PresignSubmitIdentity; request: PresignSubmitRequest };

export function planPresignSubmit(
  dialog: DialogState,
  activeTab: BrowseTabState | undefined,
): PresignSubmitPlan {
  if (dialog.kind !== "presign") {
    return { kind: "noop" };
  }
  if (isPresignSubmitStale(dialog.source, activeTab)) {
    return { kind: "stale", source: dialog.source };
  }
  const expires = boundedPresignExpiry(dialog.expires);
  const filename = normalizePresignFilename(dialog.filename);
  const identity: PresignSubmitIdentity = {
    source: dialog.source,
    key: dialog.key,
    expires,
    filename,
  };
  return {
    kind: "submit",
    identity,
    request: {
      connectionId: identity.source.connectionId,
      bucket: identity.source.bucket,
      key: identity.key,
      expiresInSeconds: expires,
      filename,
    },
  };
}

export function isPresignSubmitStale(
  source: DialogSource,
  activeTab: BrowseTabState | undefined,
): boolean {
  return !isActiveDialogSource(activeTab, source);
}

export function boundedPresignExpiry(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_PRESIGN_SECONDS;
  }
  return Math.max(1, Math.min(Math.floor(value), MAX_SIGV4_PRESIGN_SECONDS));
}

export function normalizePresignFilename(value: string): string | undefined {
  return value.trim() || undefined;
}
