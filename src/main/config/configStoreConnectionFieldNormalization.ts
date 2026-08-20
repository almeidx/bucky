import { CUSTOM_PROVIDER_TEMPLATE, PROVIDER_TEMPLATES } from "../../shared/providerTemplates.js";
import type { AddressingMode, ProviderTemplateId } from "../../shared/types.js";

export function normalizeProvider(value: unknown): ProviderTemplateId {
  return typeof value === "string" && PROVIDER_TEMPLATES.some((template) => template.id === value)
    ? (value as ProviderTemplateId)
    : CUSTOM_PROVIDER_TEMPLATE.id;
}

export function normalizeAddressing(value: unknown): AddressingMode {
  return value === "virtual" ? "virtual" : "path";
}
