import { CONFIG_SCHEMA_VERSION } from "../../shared/constants.js";
import { defaultConfig } from "../../shared/model.js";
import type { AppConfig } from "../../shared/types.js";
import { normalizeRestoredConnections } from "./configStoreConnectionNormalization.js";
import {
  normalizeBoolean,
  normalizeOptionalString,
  normalizePositiveInteger,
} from "./configStoreNormalizationPrimitives.js";

export { buildCreatedConnection, buildUpdatedConnection } from "./configStoreConnectionBuilders.js";
export { normalizeConnection } from "./configStoreConnectionNormalization.js";
export {
  normalizeBoolean,
  normalizeOptionalString,
  normalizePositiveInteger,
} from "./configStoreNormalizationPrimitives.js";

export function normalizeConfig(input: Partial<AppConfig>): AppConfig {
  const base = defaultConfig();
  if (!isSupportedSchemaVersion(input.schemaVersion)) {
    return base;
  }
  return {
    schemaVersion: CONFIG_SCHEMA_VERSION,
    rowSoftCeiling: normalizePositiveInteger(input.rowSoftCeiling, base.rowSoftCeiling),
    defaultDownloadDirectory: normalizeOptionalString(input.defaultDownloadDirectory),
    alwaysAskDownloadDirectory: normalizeBoolean(input.alwaysAskDownloadDirectory),
    verboseLogging: normalizeBoolean(input.verboseLogging),
    connections: Array.isArray(input.connections)
      ? normalizeRestoredConnections(input.connections as unknown[])
      : [],
  };
}

function isSupportedSchemaVersion(value: unknown): boolean {
  return value === undefined || value === 0 || value === 1 || value === CONFIG_SCHEMA_VERSION;
}
