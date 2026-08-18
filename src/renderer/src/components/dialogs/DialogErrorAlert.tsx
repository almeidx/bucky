import { CircleAlert } from "lucide-react";
import type { ReactElement } from "react";
import { Alert, AlertDescription, AlertTitle } from "#components/ui/alert";

export function DialogErrorAlert({
  message,
  title = "Action failed",
}: {
  message?: string;
  title?: string;
}): ReactElement | null {
  if (!message) {
    return null;
  }

  return (
    <Alert aria-label={title} role="alert" variant="destructive">
      <CircleAlert aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
