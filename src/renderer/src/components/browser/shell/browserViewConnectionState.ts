import type { BrowseTabState, ConnectionMetadata } from "../../../../../shared/types.js";

export function activeConnectionForTab(
  connections: readonly ConnectionMetadata[],
  activeTab?: Pick<BrowseTabState, "connectionId">,
): ConnectionMetadata | undefined {
  return connections.find((connection) => connection.id === activeTab?.connectionId);
}

export function browserStatusLocationForTab(
  activeConnection: ConnectionMetadata | undefined,
  activeTab?: Pick<BrowseTabState, "bucket">,
): string | undefined {
  if (!activeConnection) {
    return undefined;
  }
  const region = activeRegionForTab(activeConnection, activeTab);
  return `${activeConnection.displayName}${region ? ` · ${region}` : ""}`;
}

function activeRegionForTab(
  activeConnection: Pick<ConnectionMetadata, "bucketRegions" | "region">,
  activeTab?: Pick<BrowseTabState, "bucket">,
): string {
  return activeTab?.bucket
    ? (activeConnection.bucketRegions[activeTab.bucket] ?? activeConnection.region)
    : activeConnection.region;
}
