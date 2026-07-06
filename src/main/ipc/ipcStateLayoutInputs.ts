import type { AppState } from "../../shared/types.js";
import { isRecord, normalizeRequiredBoolean } from "./ipcStateInputPrimitives.js";

const INVALID_STATE_LAYOUT_ERROR = "State layout input must be an object.";

export function normalizeStateLayout(input: unknown): AppState["layout"] {
  if (!isRecord(input)) {
    throw new Error(INVALID_STATE_LAYOUT_ERROR);
  }
  return {
    inspectorOpen: normalizeRequiredBoolean(input.inspectorOpen, "Inspector open state"),
    transferDrawerOpen: normalizeRequiredBoolean(
      input.transferDrawerOpen,
      "Transfer drawer open state",
    ),
    diagnosticsOpen: normalizeRequiredBoolean(input.diagnosticsOpen, "Diagnostics open state"),
  };
}
