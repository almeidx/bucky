import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  ObjectRow,
  RendererSnapshot,
} from "../../../shared/types.js";
import type { PaletteAction } from "./paletteActionTypes.js";
import {
  buildBucketPaletteActions,
  buildConnectionPaletteActions,
  withJumpPaletteAction,
} from "./paletteDynamicActions.js";
import { buildSelectionPaletteActions } from "./paletteSelectionActions.js";
import { buildStaticPaletteActions } from "./paletteStaticActions.js";
import { paletteActionMatchesQuery } from "./paletteActionPresentation.js";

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
