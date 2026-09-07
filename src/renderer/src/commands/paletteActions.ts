import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  ObjectRow,
  RendererSnapshot,
} from "../../../shared/types.js";
import { dialogSourceFromTab } from "../state/dialogSourceFactories.js";
import type { FolderSizePrefixRequestState } from "../state/requestLifecycleStore.js";
import { paletteActionMatchesQuery } from "./paletteActionPresentation.js";
import type { PaletteAction } from "./paletteActionTypes.js";
import { buildSelectionActionAvailability } from "./selectionActionAvailability.js";
import {
  buildBucketPaletteActions,
  buildConnectionPaletteActions,
  withJumpPaletteAction,
} from "./paletteDynamicActions.js";
import { buildStaticPaletteActions } from "./paletteStaticActions.js";
export type { PaletteAction } from "./paletteActionTypes.js";

export function buildPaletteActions(input: {
  buckets: BucketSummary[];
  downloadPending?: boolean;
  folderSizePrefixRequests?: readonly FolderSizePrefixRequestState[];
  includeJumpAction: boolean;
  importAvailable: boolean;
  query: string;
  openingBucket?: string;
  selectedRows: ObjectRow[];
  snapshot: RendererSnapshot;
  switchingConnectionId?: ConnectionId;
  tab?: BrowseTabState;
}): PaletteAction[] {
  const query = input.query.trim();
  const actions = [
    ...buildStaticPaletteActions({
      importAvailable: input.importAvailable,
      snapshot: input.snapshot,
      tab: input.tab,
    }),
    ...buildSelectionPaletteActions(input.selectedRows, {
      downloadPending: input.downloadPending,
      prefixRequests: input.folderSizePrefixRequests,
      tab: input.tab,
    }),
    ...buildConnectionPaletteActions(
      input.snapshot.config.connections,
      input.tab?.connectionId,
      input.switchingConnectionId,
    ),
    ...buildBucketPaletteActions(input.buckets, input.tab?.bucket, input.openingBucket),
  ];
  return withJumpPaletteAction(filterPaletteActions(actions, query), {
    includeJumpAction: input.includeJumpAction,
    query,
    tab: input.tab,
  });
}

function filterPaletteActions(actions: PaletteAction[], query: string): PaletteAction[] {
  return actions.filter((action) => paletteActionMatchesQuery(action, query));
}

export function buildSelectionPaletteActions(
  selectedRows: readonly ObjectRow[],
  input: {
    downloadPending?: boolean;
    prefixRequests?: readonly FolderSizePrefixRequestState[];
    tab?: BrowseTabState;
  } = {},
): PaletteAction[] {
  if (selectedRows.length === 0) {
    return [];
  }
  const availability = buildSelectionActionAvailability({
    bucket: input.tab?.bucket,
    prefixRequests: input.prefixRequests,
    rows: selectedRows,
    source: dialogSourceFromTab(input.tab),
  });
  return [
    {
      value: "download",
      label: "Download Selection",
      ...(input.downloadPending ? { disabledReason: "Preparing download.", pending: true } : {}),
    },
    {
      value: "download-options",
      label: "Download Options",
      ...(input.downloadPending ? { disabled: true } : {}),
    },
    { value: "copy-key", label: availability.copyKeys.label },
    {
      value: "copy-uri",
      label: availability.copyUris.label,
      disabledReason: availability.copyUris.disabledReason,
    },
    ...(availability.folderSize
      ? [
          {
            value: "calculate-folder-size",
            label: availability.folderSize.label,
            ...(availability.folderSize.disabledReason
              ? { disabledReason: availability.folderSize.disabledReason }
              : {}),
            ...(availability.folderSize.pending ? { pending: true } : {}),
          },
        ]
      : []),
    { value: "copy-selection", label: "Copy selection" },
    { value: "delete-selection", label: "Delete Selection" },
    { value: "rename-selection", label: "Move selection" },
    ...singleObjectPaletteActions(selectedRows),
  ];
}

function singleObjectPaletteActions(selectedRows: readonly ObjectRow[]): PaletteAction[] {
  return selectedRows.length === 1 && selectedRows[0]?.type !== "prefix"
    ? [
        { value: "preview-object", label: "Preview Object" },
        { value: "edit-tags", label: "Edit Tags" },
        { value: "edit-metadata", label: "Rewrite metadata" },
        { value: "copy-public-url", label: "Copy public URL" },
        { value: "presign-object", label: "Create Presigned URL" },
      ]
    : [];
}
