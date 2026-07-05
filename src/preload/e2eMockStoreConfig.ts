import type {
  ConnectionId,
  CreateConnectionInput,
  RendererSnapshot,
  UpdateConnectionInput,
} from "../shared/types.js";
import { buildCreatedConnection, buildUpdatedConnection } from "./e2eMockConnections.js";

export function addMockConnection(
  snapshot: RendererSnapshot,
  input: CreateConnectionInput,
  sequence: number,
): RendererSnapshot {
  return {
    ...snapshot,
    config: {
      ...snapshot.config,
      connections: [...snapshot.config.connections, buildCreatedConnection(input, sequence)],
    },
  };
}

export function updateMockConnection(
  snapshot: RendererSnapshot,
  input: UpdateConnectionInput,
): RendererSnapshot {
  const connection = snapshot.config.connections.find((item) => item.id === input.id);
  if (!connection) {
    throw new Error("Connection not found.");
  }
  return {
    ...snapshot,
    config: {
      ...snapshot.config,
      connections: snapshot.config.connections.map((item) =>
        item.id === input.id ? buildUpdatedConnection(item, input) : item,
      ),
    },
  };
}

export function removeMockConnection(
  snapshot: RendererSnapshot,
  id: ConnectionId,
): RendererSnapshot {
  return {
    ...snapshot,
    config: {
      ...snapshot.config,
      connections: snapshot.config.connections.filter((connection) => connection.id !== id),
    },
  };
}

export function rememberMockBucketRegion(
  snapshot: RendererSnapshot,
  rememberedConnectionId: ConnectionId,
  bucket: string,
  region: string,
): RendererSnapshot {
  return {
    ...snapshot,
    config: {
      ...snapshot.config,
      connections: snapshot.config.connections.map((connection) =>
        connection.id === rememberedConnectionId
          ? {
              ...connection,
              bucketRegions: {
                ...connection.bucketRegions,
                [bucket]: region,
              },
            }
          : connection,
      ),
    },
  };
}

export function setMockDownloadPreferences(
  snapshot: RendererSnapshot,
  directory: string | undefined,
  alwaysAsk: boolean,
): RendererSnapshot {
  return {
    ...snapshot,
    config: {
      ...snapshot.config,
      defaultDownloadDirectory: directory,
      alwaysAskDownloadDirectory: alwaysAsk,
    },
  };
}

export function setMockRowSoftCeiling(
  snapshot: RendererSnapshot,
  ceiling: number,
): RendererSnapshot {
  return {
    ...snapshot,
    config: {
      ...snapshot.config,
      rowSoftCeiling: ceiling,
    },
  };
}

export function setMockVerboseLogging(
  snapshot: RendererSnapshot,
  verbose: boolean,
): RendererSnapshot {
  return {
    ...snapshot,
    config: {
      ...snapshot.config,
      verboseLogging: verbose,
    },
  };
}
