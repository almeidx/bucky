import { buildPaletteActions } from "../../commands/paletteActions.js";
import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  ObjectRow,
  RendererSnapshot,
} from "../../../../shared/types.js";

export interface AppShellPaletteActionsOptions {
  buckets: BucketSummary[];
  importAvailable: boolean;
  query: string;
  querySeeded: boolean;
  selectedRows: ObjectRow[];
  snapshot: RendererSnapshot;
  switchingConnectionId?: ConnectionId;
  tab?: BrowseTabState;
}

export function buildAppShellPaletteActions({
  buckets,
  importAvailable,
  query,
  querySeeded,
  selectedRows,
  snapshot,
  switchingConnectionId,
  tab,
}: AppShellPaletteActionsOptions): ReturnType<typeof buildPaletteActions> {
  return buildPaletteActions({
    buckets,
    includeJumpAction: !querySeeded,
    importAvailable,
    query,
    selectedRows,
    snapshot,
    switchingConnectionId,
    tab,
  });
}
