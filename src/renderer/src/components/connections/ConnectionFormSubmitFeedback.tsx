import { CircleAlert } from "lucide-react";
import { useLayoutEffect, useRef, type ReactElement } from "react";
import { Alert, AlertDescription, AlertTitle } from "#components/ui/alert";

interface ConnectionFormSubmitFeedbackProps {
  error?: string;
  isSubmitting: boolean;
}

export function ConnectionFormSubmitFeedback({
  error,
  isSubmitting,
}: ConnectionFormSubmitFeedbackProps): ReactElement | null {
  const feedbackRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!error || isSubmitting) {
      return;
    }
    const viewport = feedbackRef.current?.closest<HTMLElement>(
      "[data-slot='scroll-area-viewport']",
    );
    if (viewport) {
      viewport.scrollTop = 0;
    }
  }, [error, isSubmitting]);

  if (isSubmitting) {
    return null;
  }
  if (error) {
    return (
      <Alert ref={feedbackRef} aria-label="Connection not saved" variant="destructive">
        <CircleAlert aria-hidden="true" />
        <AlertTitle>Connection not saved</AlertTitle>
        <AlertDescription>
          {error} Your entries remain in the form; choose Save to retry.
        </AlertDescription>
      </Alert>
    );
  }
  return null;
}
