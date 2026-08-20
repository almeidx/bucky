import { ipcMain } from "electron";
import { getProviderTemplate } from "../../shared/providerTemplates.js";
import type {
  ConnectionId,
  ConnectionMetadata,
  CreateConnectionInput,
  RendererSnapshot,
  SecretPayload,
} from "../../shared/types.js";
import { discoverImportCandidates, loadImportMaterial } from "../importers/importers.js";
import {
  hasSecretMaterial,
  importRequiresAcceptedHttpWarning,
} from "./ipcConnectionHttpWarnings.js";
import { normalizeSecretPayload } from "./ipcConnectionInputs.js";

export interface ConnectionImportIpcHost {
  configStore: {
    removeConnection(id: ConnectionId): Promise<void>;
    upsertConnection(input: CreateConnectionInput): Promise<ConnectionMetadata>;
  };
  secretStore: {
    saveSecret(
      connection: ConnectionMetadata,
      secret: SecretPayload,
      options?: { allowPlaintextFallback?: boolean },
    ): Promise<ConnectionMetadata>;
  };
  s3: {
    invalidateClientCache(connectionId: ConnectionId): void;
  };
  broadcast(): Promise<void>;
  snapshot(): Promise<RendererSnapshot>;
}

export function registerConnectionImportIpc(host: ConnectionImportIpcHost): void {
  ipcMain.handle("import:candidates", async () => (await discoverImportCandidates()).candidates);
  ipcMain.handle(
    "import:connection",
    async (
      _event,
      candidateId: unknown,
      acceptedHttpWarning: unknown = false,
      acceptPlaintextStorage: unknown = false,
    ) => {
      const material = await loadImportMaterial(normalizeRequiredImportCandidateId(candidateId));
      if (!material) {
        throw new Error("Selected import source has no readable secret material.");
      }
      const secret = normalizeSecretPayload(material.secret);
      if (!secret) {
        throw new Error("Selected import source has no readable secret material.");
      }
      const endpoint = material.candidate.endpoint ?? "";
      const provider = material.candidate.provider ?? "custom";
      const importRequiresHttpWarning = importRequiresAcceptedHttpWarning({
        acceptedHttpWarning,
        endpoint,
        hasSecret: hasSecretMaterial(secret),
        requiresHttpWarning: material.candidate.requiresHttpWarning,
      });
      const template = getProviderTemplate(provider);
      const connection = await host.configStore.upsertConnection({
        displayName: material.candidate.displayName,
        provider,
        endpoint: endpoint || template.endpointHint,
        region: material.candidate.region ?? template.regionHint,
        addressing: material.candidate.addressing ?? template.addressingHint,
        skipTlsVerify: false,
        acceptedHttpWarning: importRequiresHttpWarning ? true : false,
        acceptedTlsWarning: false,
        pinnedBuckets: [],
        secret,
      });
      try {
        await host.secretStore.saveSecret(connection, secret, {
          allowPlaintextFallback: acceptPlaintextStorage === true,
        });
      } catch (error) {
        await host.configStore.removeConnection(connection.id).catch(() => undefined);
        throw error;
      }
      host.s3.invalidateClientCache(connection.id);
      await host.broadcast();
      return host.snapshot();
    },
  );
}

const INVALID_IMPORT_CANDIDATE_ID_ERROR = "Import candidate id must be a non-empty string.";

function normalizeRequiredImportCandidateId(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error(INVALID_IMPORT_CANDIDATE_ID_ERROR);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(INVALID_IMPORT_CANDIDATE_ID_ERROR);
  }
  return trimmed;
}
