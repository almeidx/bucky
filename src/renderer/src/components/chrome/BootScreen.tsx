import { Alert, AlertAction, AlertDescription, AlertTitle } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "#components/ui/card";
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
          <AlertTitle>Workspace restoration failed.</AlertTitle>
          <AlertDescription>{startupError}</AlertDescription>
          <AlertAction>
            <Button size="sm" type="button" variant="outline" onClick={onRetry}>
              Retry
            </Button>
          </AlertAction>
        </Alert>
      ) : (
        <Card aria-busy="true" aria-live="polite" className="boot-panel">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Spinner aria-hidden="true" />
              Restoring your workspace
            </CardTitle>
            <CardDescription>Reopening your tabs, layout, and recent activity.</CardDescription>
          </CardHeader>
        </Card>
      )}
    </main>
  );
}
