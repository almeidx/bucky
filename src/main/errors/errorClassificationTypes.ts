import type { NormalizedError } from "../../shared/types.js";

export type NormalizedErrorCommon = Pick<
  NormalizedError,
  "redactedDetail" | "httpStatus" | "providerRequestId" | "retryCount"
>;

export interface ErrorClassificationContext {
  lower: string;
  operation: string;
  message: string;
  httpStatus: number | undefined;
  correctRegion: string | undefined;
  common: NormalizedErrorCommon;
}
