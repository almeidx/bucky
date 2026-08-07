import { Alert, AlertAction, AlertDescription, AlertTitle } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import { AlertTriangle } from "lucide-react";
import type { ReactElement } from "react";
import { useStartupError } from "../../state/appUiStore.js";
import { BootLoadingScreen } from "./BootLoadingScreen.js";

interface BootScreenProps {
  onRetry(): void;
}

export function BootScreen({ onRetry }: BootScreenProps): ReactElement {
  const startupError = useStartupError();

  if (!startupError) {
    return <BootLoadingScreen />;
  }

  return (
    <main className="boot">
      <Alert className="boot-panel" variant="destructive">
        <AlertTriangle />
        <AlertTitle>Workspace restoration failed.</AlertTitle>
        <AlertDescription>{startupError}</AlertDescription>
        <AlertAction>
          <Button size="sm" type="button" variant="outline" onClick={onRetry}>
            Retry
          </Button>
        </AlertAction>
      </Alert>
    </main>
  );
}
