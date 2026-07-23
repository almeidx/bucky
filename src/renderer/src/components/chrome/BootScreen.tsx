import { Alert, AlertAction, AlertDescription, AlertTitle } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import { AlertTriangle } from "lucide-react";
import type { ReactElement } from "react";
import { useStartupError } from "../../state/appUiStore.js";

interface BootScreenProps {
  onRetry(): void;
}

export function BootScreen({ onRetry }: BootScreenProps): ReactElement {
  const startupError = useStartupError();

  return (
    <main className="boot">
      {startupError ? (
        <Alert className="boot-panel" variant="destructive">
          <AlertTriangle />
          <AlertTitle>Startup failed.</AlertTitle>
          <AlertDescription>{startupError}</AlertDescription>
          <AlertAction>
            <Button size="sm" type="button" variant="outline" onClick={onRetry}>
              Retry
            </Button>
          </AlertAction>
        </Alert>
      ) : (
        <Spinner aria-label="Loading Bucky" />
      )}
    </main>
  );
}
