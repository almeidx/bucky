import type {
  BrowseTabState,
  BucketSummary,
  RendererConnectionMetadata,
} from "../../../shared/types.js";
import type { PaletteAction } from "./paletteActionTypes.js";

export function buildConnectionPaletteActions(
  connections: readonly RendererConnectionMetadata[],
): PaletteAction[] {
  return connections.map((connection) => ({
    value: `connection:${connection.id}`,
    label: `Switch Connection: ${connection.displayName}`,
  }));
}

export function buildBucketPaletteActions(buckets: readonly BucketSummary[]): PaletteAction[] {
  return buckets.map((bucket) => ({
    value: `bucket:${bucket.name}`,
    label: `Open Bucket: ${bucket.name}`,
  }));
}

export function withJumpPaletteAction(
  actions: PaletteAction[],
  {
    includeJumpAction,
    query,
    tab,
  }: {
    includeJumpAction: boolean;
    query: string;
    tab?: BrowseTabState;
  },
): PaletteAction[] {
  return includeJumpAction && query && tab?.connectionId && tab.bucket
    ? [...actions, { value: `jump:${query}`, label: `Jump to Path: ${query}` }]
    : actions;
}
