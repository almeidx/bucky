import type { AppState } from "../../shared/types.js";
import { normalizeBoolean } from "./stateStoreNormalizationPrimitives.js";

export function normalizeLayout(input: unknown, fallback: AppState["layout"]): AppState["layout"] {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return fallback;
  }
  const layout = input as Partial<AppState["layout"]>;
  return {
    inspectorOpen: normalizeBoolean(layout.inspectorOpen, fallback.inspectorOpen),
    transferDrawerOpen: normalizeBoolean(layout.transferDrawerOpen, fallback.transferDrawerOpen),
    diagnosticsOpen: normalizeBoolean(layout.diagnosticsOpen, fallback.diagnosticsOpen),
  };
}
