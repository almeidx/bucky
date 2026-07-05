import type {
  BrowseTabState,
  BucketSummary,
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

export type { PaletteAction } from "./paletteActionTypes.js";

export function buildPaletteActions(input: {
  buckets: BucketSummary[];
  includeJumpAction: boolean;
  importAvailable: boolean;
  query: string;
  selectedRows: ObjectRow[];
  snapshot: RendererSnapshot;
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
    ...buildConnectionPaletteActions(input.snapshot.config.connections),
    ...buildBucketPaletteActions(input.buckets),
  ];
  return withJumpPaletteAction(filterPaletteActions(actions, query), {
    includeJumpAction: input.includeJumpAction,
    query,
    tab: input.tab,
  });
}

function filterPaletteActions(actions: PaletteAction[], query: string): PaletteAction[] {
  const queryLower = query.toLowerCase();
  return queryLower
    ? actions.filter((action) => action.label.toLowerCase().includes(queryLower))
    : actions;
}
