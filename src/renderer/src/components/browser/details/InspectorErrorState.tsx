import { AlertCircle, RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "#components/ui/alert";
import { Button } from "#components/ui/button";

interface InspectorErrorStateProps {
  message: string;
  objectKey: string;
  onRetry(objectKey: string): void;
}

export function InspectorErrorState({
  message,
  objectKey,
  onRetry,
}: InspectorErrorStateProps): ReactElement {
  return (
    <div className="p-4">
      <Alert variant="destructive">
        <AlertCircle />
        <AlertTitle>Object details unavailable</AlertTitle>
        <AlertDescription>{message}</AlertDescription>
        <AlertAction>
          <Button
            aria-label={`Retry loading details for ${objectKey}`}
            onClick={() => onRetry(objectKey)}
            size="xs"
            type="button"
            variant="outline"
          >
            <RefreshCw data-icon="inline-start" />
            Retry
          </Button>
        </AlertAction>
      </Alert>
    </div>
  );
}
