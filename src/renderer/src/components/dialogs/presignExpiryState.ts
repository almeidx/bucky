import {
  DEFAULT_PRESIGN_SECONDS,
  MAX_SIGV4_PRESIGN_SECONDS,
} from "../../../../shared/constants.js";

export function boundedPresignExpiry(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_PRESIGN_SECONDS;
  }
  return Math.max(1, Math.min(Math.floor(value), MAX_SIGV4_PRESIGN_SECONDS));
}
