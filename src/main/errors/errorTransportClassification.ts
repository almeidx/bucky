import { type NormalizedError } from "../../shared/types.js";
import { type ErrorClassificationContext } from "./errorClassificationTypes.js";

export function classifyTransportError(
  context: ErrorClassificationContext,
): NormalizedError | undefined {
  const { common, httpStatus, lower } = context;
  if (lower.includes("custom ca bundle") || lower.includes("ca bundle")) {
    return {
      category: "tls",
      title: "Custom CA bundle unavailable",
      message: "The configured custom CA bundle could not be read.",
      hint: "Check the custom CA bundle path and file permissions, then retry.",
      ...common,
    };
  }
  if (isTlsFailure(lower)) {
    return {
      category: "tls",
      title: "TLS certificate problem",
      message: "The endpoint certificate could not be verified.",
      hint: "Configure a custom CA bundle. Use skip TLS verification only as a last resort.",
      ...common,
    };
  }
  if (isNetworkFailure(lower)) {
    return {
      category: "network",
      title: "Endpoint unreachable",
      message: "Bucky could not reach the endpoint.",
      hint: "Check the endpoint URL, proxy environment variables, network, and scheme.",
      ...common,
    };
  }
  if (lower.includes("preconditionfailed") || httpStatus === 412) {
    return {
      category: "precondition-failed",
      title: "Object changed during operation",
      message: "The provider rejected a precondition while the operation was running.",
      hint: "Retry. Move operations keep the original untouched unless its copy succeeded.",
      ...common,
    };
  }
  return undefined;
}

export function isNetworkFailure(lower: string): boolean {
  const transportMarkers = [
    "econnaborted",
    "econnrefused",
    "econnreset",
    "ehostunreach",
    "enetunreach",
    "epipe",
    "etimedout",
    "eai_again",
    "enotfound",
    "connection refused",
    "connection reset",
    "connect timeout",
    "connect timed out",
    "network unreachable",
    "no route to host",
    "broken pipe",
    "socket hang up",
  ];

  return transportMarkers.some((needle) => lower.includes(needle)) || /\bdns\b/u.test(lower);
}

export function isTlsFailure(lower: string): boolean {
  const explicitTlsMarkers = [/\btls\b/u, /\btlsv\d/u, /\berr_(?:ssl_)?tls/u];

  return (
    lower.includes("certificate") ||
    lower.includes("self-signed") ||
    lower.includes("self signed") ||
    explicitTlsMarkers.some((marker) => marker.test(lower))
  );
}
