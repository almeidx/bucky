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
