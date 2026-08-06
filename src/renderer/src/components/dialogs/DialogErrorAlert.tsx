import { CircleAlert } from "lucide-react";
import type { ReactElement } from "react";
import { Alert, AlertDescription, AlertTitle } from "#components/ui/alert";

export function DialogErrorAlert({ message }: { message?: string }): ReactElement | null {
  if (!message) {
    return null;
  }

  return (
    <Alert aria-label="Action failed" role="alert" variant="destructive">
      <CircleAlert aria-hidden="true" />
      <AlertTitle>Action failed</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
