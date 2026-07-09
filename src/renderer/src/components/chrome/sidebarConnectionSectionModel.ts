import { formatCount } from "../../../../shared/model.js";
import { getProviderTemplate } from "../../../../shared/providers.js";
import type { ConnectionMetadata } from "../../../../shared/types.js";

export interface SidebarConnectionSectionModel {
  countLabel: string;
  rows: SidebarConnectionRowModel[];
}

export interface SidebarConnectionRowModel {
  active: boolean;
  displayName: string;
  errorDetail?: string;
  id: ConnectionMetadata["id"];
  providerSummary: string;
  status: ConnectionMetadata["status"];
  statusSummary: string;
}

export interface SidebarConnectionSectionModelOptions {
  activeConnection?: Pick<ConnectionMetadata, "id">;
  connections: readonly ConnectionMetadata[];
  testingConnectionId?: ConnectionMetadata["id"];
}

export function buildSidebarConnectionSectionModel({
  activeConnection,
  connections,
  testingConnectionId,
}: SidebarConnectionSectionModelOptions): SidebarConnectionSectionModel {
  return {
    countLabel: formatConnectionCount(connections.length),
    rows: connections.map((connection) =>
      sidebarConnectionRowModel(connection, activeConnection, testingConnectionId),
    ),
  };
}

function sidebarConnectionRowModel(
  connection: ConnectionMetadata,
  activeConnection: Pick<ConnectionMetadata, "id"> | undefined,
  testingConnectionId: ConnectionMetadata["id"] | undefined,
): SidebarConnectionRowModel {
  const status = connection.id === testingConnectionId ? "loading" : connection.status;
  return {
    active: connection.id === activeConnection?.id,
    displayName: connection.displayName,
    errorDetail: connectionErrorDetail(connection, status),
    id: connection.id,
    providerSummary: connectionProviderSummary(connection),
    status,
    statusSummary: connectionStatusSummary(connection, status),
  };
}

function formatConnectionCount(count: number): string {
  return count === 1 ? "1 connection" : `${formatCount(count)} connections`;
}

function connectionProviderSummary(connection: ConnectionMetadata): string {
  const providerName = getProviderTemplate(connection.provider).name;
  return connection.region ? `${providerName} · ${connection.region}` : providerName;
}

function connectionStatusSummary(
  connection: ConnectionMetadata,
  status: ConnectionMetadata["status"] = connection.status,
): string {
  return `${connection.maskedAccessKeyId || connection.provider} · ${status}`;
}

function connectionErrorDetail(
  connection: ConnectionMetadata,
  status: ConnectionMetadata["status"] = connection.status,
): string | undefined {
  if (status !== "error") {
    return undefined;
  }
  return connection.lastValidation?.error?.message ?? connection.lastValidation?.message;
}
