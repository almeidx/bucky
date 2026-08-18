import type { ConnectionStatus } from "../../../../shared/types.js";

export function connectionStatusLabel(status: ConnectionStatus): string {
  switch (status) {
    case "error":
      return "Error";
    case "loading":
      return "Testing";
    case "unverified":
      return "Not tested";
    case "verified":
      return "Verified";
  }
}

export function connectionStatusBadgeVariant(
  status: ConnectionStatus,
): "destructive" | "outline" | "secondary" {
  if (status === "error") {
    return "destructive";
  }

  return status === "unverified" ? "outline" : "secondary";
}
