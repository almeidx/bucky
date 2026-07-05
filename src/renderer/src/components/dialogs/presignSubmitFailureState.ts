import { normalizedProviderError } from "../../app/appErrorState.js";

export function presignSubmitFailureStatus(error: unknown): string {
  return (
    normalizedProviderError(error)?.message ??
    (error instanceof Error ? error.message : "Presigned URL generation failed.")
  );
}
