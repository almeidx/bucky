import type { ValidationResult } from "../../../../shared/types.js";
import {
  CONNECTION_CREATION_ROLLBACK_FAILED_ERROR,
  PLAINTEXT_CONSENT_REQUIRED_ERROR,
} from "../../../../shared/constants.js";
import { normalizedProviderError, userActionErrorMessage } from "../state/appErrorState.js";

export interface ConnectionTestFailureState {
  message: string;
  status: string;
  validation: ValidationResult;
}

export function connectionTestFailureState(
  error: unknown,
  checkedAt: string,
): ConnectionTestFailureState {
  const normalizedError = normalizedProviderError(error);
  const message = normalizedError?.message.trim() || userActionErrorMessage(error);
  return {
    message,
    status: connectionTestFailedStatus(message),
    validation: {
      ok: false,
      checkedAt,
      message,
      ...(normalizedError ? { error: normalizedError } : {}),
    },
  };
}

export function connectionSaveFailedStatus(error: unknown): string {
  return `Connection save failed: ${userActionErrorMessage(error)}`;
}

export function isPlaintextConsentRequiredError(error: unknown): boolean {
  const message = userActionErrorMessage(error);
  return (
    !message.includes(CONNECTION_CREATION_ROLLBACK_FAILED_ERROR) &&
    message.includes(PLAINTEXT_CONSENT_REQUIRED_ERROR)
  );
}

export function isConnectionCreationRollbackFailedError(error: unknown): boolean {
  return userActionErrorMessage(error).includes(CONNECTION_CREATION_ROLLBACK_FAILED_ERROR);
}

export function connectionSnapshotRefreshFailedStatus(error: unknown): string {
  return `Connection snapshot refresh failed: ${userActionErrorMessage(error)}`;
}

function connectionTestFailedStatus(message: string): string {
  return `Connection test failed: ${message}`;
}
