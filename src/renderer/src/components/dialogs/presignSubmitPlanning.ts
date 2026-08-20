import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogStore.js";
import { boundedPresignExpiry } from "./presignExpiryState.js";

export const PRESIGN_SUBMIT_STALE_STATUS =
  "Presign selection changed. Select the object again to create a presigned URL.";

export type PresignSubmitRequest = Parameters<BuckyApi["presign"]>[0];

export interface PresignSubmitContext {
  expires: number;
  key: string;
  source: DialogSource;
}

export type PresignSubmitPlan =
  | { kind: "noop" }
  | { kind: "stale"; source: DialogSource }
  | { kind: "submit"; context: PresignSubmitContext; request: PresignSubmitRequest };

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
  const context: PresignSubmitContext = {
    source: dialog.source,
    key: dialog.key,
    expires,
  };
  return {
    kind: "submit",
    context,
    request: {
      connectionId: context.source.connectionId,
      bucket: context.source.bucket,
      key: context.key,
      expiresInSeconds: expires,
      filename: dialog.filename || undefined,
    },
  };
}

export function isPresignSubmitStale(
  source: DialogSource,
  activeTab: BrowseTabState | undefined,
): boolean {
  return !isActiveDialogSource(activeTab, source);
}
