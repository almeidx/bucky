import {
  type BrowseTabState,
  type BucketSummary,
  type ConnectionId,
  type ObjectRow,
  type RendererSnapshot,
} from "../../../shared/types.js";
import { paletteActionMatchesQuery } from "./paletteActionPresentation.js";
import { type PaletteAction } from "./paletteActionTypes.js";
import {
  buildBucketPaletteActions,
  buildConnectionPaletteActions,
  withJumpPaletteAction,
} from "./paletteDynamicActions.js";
import { buildStaticPaletteActions } from "./paletteStaticActions.js";
export type { PaletteAction } from "./paletteActionTypes.js";

export function buildPaletteActions(input: {
  buckets: BucketSummary[];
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
    ...buildSelectionPaletteActions(input.selectedRows),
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

export function buildSelectionPaletteActions(selectedRows: readonly ObjectRow[]): PaletteAction[] {
  if (selectedRows.length === 0) {
    return [];
  }
  return [
    { value: "download", label: "Download Selection" },
    { value: "download-options", label: "Download Options" },
    { value: "copy-key", label: "Copy Keys" },
    { value: "copy-uri", label: "Copy S3 URIs" },
    { value: "copy-selection", label: "Copy Selection to Prefix" },
    { value: "delete-selection", label: "Delete Selection" },
    { value: "rename-selection", label: "Rename or Move Selection" },
    ...singleObjectPaletteActions(selectedRows),
  ];
}

function singleObjectPaletteActions(selectedRows: readonly ObjectRow[]): PaletteAction[] {
  return selectedRows.length === 1 && selectedRows[0]?.type !== "prefix"
    ? [
        { value: "preview-object", label: "Preview Object" },
        { value: "edit-tags", label: "Edit Tags" },
        { value: "edit-metadata", label: "Edit Metadata" },
        { value: "presign-object", label: "Create Presigned URL" },
      ]
    : [];
}
