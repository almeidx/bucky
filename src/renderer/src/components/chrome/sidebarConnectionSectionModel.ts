import { formatCount } from "../../../../shared/modelFormatting.js";
import { getProviderTemplate } from "../../../../shared/providerTemplates.js";
import type { ConnectionMetadata } from "../../../../shared/types.js";

export interface SidebarConnectionSectionModel {
  countLabel: string;
  rows: SidebarConnectionRowModel[];
}

export interface SidebarConnectionRowModel {
  active: boolean;
  credentialSummary: string;
  displayName: string;
  errorDetail?: string;
  id: ConnectionMetadata["id"];
  providerSummary: string;
  status: ConnectionMetadata["status"];
  switching?: boolean;
}

export interface SidebarConnectionSectionModelOptions {
  activeConnection?: Pick<ConnectionMetadata, "id">;
  connections: readonly ConnectionMetadata[];
  switchingConnectionId?: ConnectionMetadata["id"];
  testingConnectionId?: ConnectionMetadata["id"];
}

export function buildSidebarConnectionSectionModel({
  activeConnection,
  connections,
  switchingConnectionId,
  testingConnectionId,
}: SidebarConnectionSectionModelOptions): SidebarConnectionSectionModel {
  return {
    countLabel: formatConnectionCount(connections.length),
    rows: connections.map((connection) =>
      sidebarConnectionRowModel(
        connection,
        activeConnection,
        switchingConnectionId,
        testingConnectionId,
      ),
    ),
  };
}

function sidebarConnectionRowModel(
  connection: ConnectionMetadata,
  activeConnection: Pick<ConnectionMetadata, "id"> | undefined,
  switchingConnectionId: ConnectionMetadata["id"] | undefined,
  testingConnectionId: ConnectionMetadata["id"] | undefined,
): SidebarConnectionRowModel {
  const status = connection.id === testingConnectionId ? "loading" : connection.status;
  return {
    active: connection.id === activeConnection?.id,
    credentialSummary: connection.maskedAccessKeyId || connection.provider,
    displayName: connection.displayName,
    errorDetail: connectionErrorDetail(connection, status),
    id: connection.id,
    providerSummary: connectionProviderSummary(connection),
    status,
    ...(connection.id === switchingConnectionId ? { switching: true } : {}),
  };
}

function formatConnectionCount(count: number): string {
  return formatCount(count);
}

function connectionProviderSummary(connection: ConnectionMetadata): string {
  const providerName = getProviderTemplate(connection.provider).name;
  return connection.region ? `${providerName} · ${connection.region}` : providerName;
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
