import type { ReactElement } from "react";

interface ConnectionFieldErrorProps {
  errors: readonly unknown[];
  id: string;
}

export function ConnectionFieldError({
  errors,
  id,
}: ConnectionFieldErrorProps): ReactElement | null {
  const message = connectionFieldErrorMessage(errors);
  if (!message) {
    return null;
  }
  return (
    <small className="connection-field-error" id={id} role="alert">
      {message}
    </small>
  );
}

export function connectionFieldErrorMessage(errors: readonly unknown[]): string | undefined {
  const error = errors.find(Boolean);
  if (!error) {
    return undefined;
  }
  if (typeof error === "string") {
    return error;
  }
  if (typeof error === "object" && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return String(error);
}

export function connectionFieldHasError(errors: readonly unknown[]): boolean {
  return connectionFieldErrorMessage(errors) !== undefined;
}
