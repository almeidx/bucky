import { CircleAlert } from "lucide-react";
import type { ReactElement } from "react";
import { Alert, AlertDescription, AlertTitle } from "#components/ui/alert";

export function DialogErrorAlert({ message }: { message?: string }): ReactElement | null {
  if (!message) {
    return null;
  }

  return (
    <Alert aria-label="Action failed" className="min-w-0" role="alert" variant="destructive">
      <CircleAlert aria-hidden="true" />
      <AlertTitle>Action failed</AlertTitle>
      <AlertDescription className="min-w-0 break-words">{message}</AlertDescription>
    </Alert>
  );
}
