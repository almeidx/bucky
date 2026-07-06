import type { AddressingMode } from "../../shared/types.js";

export function requiresHttpWarning(endpoint: string | undefined, hasSecret: boolean): boolean {
  return Boolean(endpoint?.trim().toLowerCase().startsWith("http://") && hasSecret);
}

export function parseAddressing(value?: string): AddressingMode | undefined {
  if (!value) {
    return undefined;
  }
  return value === "path" || value === "path_style" ? "path" : "virtual";
}
