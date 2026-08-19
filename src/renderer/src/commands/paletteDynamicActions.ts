import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  RendererConnectionMetadata,
} from "../../../shared/types.js";
import { getProviderTemplate } from "../../../shared/providers.js";
import type { PaletteAction } from "./paletteActionTypes.js";

export function buildConnectionPaletteActions(
  connections: readonly RendererConnectionMetadata[],
  activeConnectionId?: ConnectionId,
  switchingConnectionId?: ConnectionId,
): PaletteAction[] {
  return connections.map((connection) => {
    const pending = connection.id === switchingConnectionId;
    const metadata = connectionMetadata(connection);
    return {
      ...(connection.id === activeConnectionId ? { current: true } : {}),
      keywords: ["switch", "connection"],
      value: `connection:${connection.id}`,
      label: connection.displayName,
      metadata: pending ? `${metadata} · Switching…` : metadata,
      ...(pending ? { pending: true } : {}),
    };
  });
}

function connectionMetadata(connection: RendererConnectionMetadata): string {
  return [
    getProviderTemplate(connection.provider).name,
    connection.region,
    connection.maskedAccessKeyId,
  ]
    .filter(Boolean)
    .join(" · ");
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
